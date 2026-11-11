import 'dotenv/config';
import http from 'node:http';
import { parse } from 'node:url';
import next from 'next';
import { WebSocketServer } from 'ws';
import Redis from 'ioredis';
import { jwtVerify } from 'jose';
import { isAuthorizedForScope, loadAgentIdentity } from './server/realtime-auth.mjs';
import { dispatchRealtimeEvent } from './server/realtime-relay.mjs';

const dev = process.env.NODE_ENV !== 'production';
const hostname = process.env.WS_HOST || process.env.HOSTNAME || '0.0.0.0';
const port = parseInt(
  process.env.PORT || process.env.WS_PORT || process.env.APP_PORT || '3000',
  10
);

const knownInsecureSecrets = [
  'dev-session-secret-change-in-production',
  'tta-crm-super-secret-default-key-32chars',
  'change-this-to-a-secure-random-32-byte-hex-string',
];
const rawSessionSecret = process.env.SESSION_SECRET || '';
if (!dev && (!rawSessionSecret || rawSessionSecret.length < 32 || knownInsecureSecrets.includes(rawSessionSecret))) {
  console.error('FATAL: Insecure or default SESSION_SECRET in production. Exiting.');
  process.exit(1);
}

const JWT_SECRET = new TextEncoder().encode(
  rawSessionSecret || 'tta-crm-super-secret-default-key-32chars'
);

const REDIS_HOST = process.env.REDIS_HOST || '127.0.0.1';
const REDIS_PORT = parseInt(process.env.REDIS_PORT || '6379', 10);
const REDIS_PASSWORD = process.env.REDIS_PASSWORD || undefined;
const REDIS_DB = parseInt(process.env.REDIS_DB || '0', 10);
const REALTIME_REDIS_CHANNEL = 'ttacrm:realtime:events';

// Separate customer domain (e.g. chat.tongtji.com); null when not configured
// or identical to APP_URL. Mirrors getCustomerHost() in src/lib/app-urls.ts.
function hostOf(url) {
  try {
    return url ? new URL(url.trim()).hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}
const CUSTOMER_HOST = (() => {
  const customer = hostOf(process.env.CUSTOMER_APP_URL);
  return customer && customer !== hostOf(process.env.APP_URL) ? customer : null;
})();

// Map: scope -> Set of WebSockets
const topicSubscriptions = new Map();

function addToScope(scope, ws) {
  if (!topicSubscriptions.has(scope)) {
    topicSubscriptions.set(scope, new Set());
  }
  topicSubscriptions.get(scope).add(ws);
  if (!ws.subscribedScopes) {
    ws.subscribedScopes = new Set();
  }
  ws.subscribedScopes.add(scope);
}

function removeFromScope(scope, ws) {
  if (topicSubscriptions.has(scope)) {
    topicSubscriptions.get(scope).delete(ws);
    if (topicSubscriptions.get(scope).size === 0) {
      topicSubscriptions.delete(scope);
    }
  }
  if (ws.subscribedScopes) {
    ws.subscribedScopes.delete(scope);
  }
}

function removeClientFromAllScopes(ws) {
  if (ws.subscribedScopes) {
    for (const scope of ws.subscribedScopes) {
      if (topicSubscriptions.has(scope)) {
        topicSubscriptions.get(scope).delete(ws);
        if (topicSubscriptions.get(scope).size === 0) {
          topicSubscriptions.delete(scope);
        }
      }
    }
    ws.subscribedScopes.clear();
  }
}

function parseCookie(cookieString) {
  if (!cookieString) return {};
  return cookieString.split(';').reduce((acc, cookie) => {
    const [key, value] = cookie.trim().split('=');
    if (key && value) {
      acc[key] = decodeURIComponent(value);
    }
    return acc;
  }, {});
}

// Initialize Next.js app
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();
const upgradeHandler = typeof app.getUpgradeHandler === 'function' ? app.getUpgradeHandler() : null;

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = parse(req.url, true);
    await handle(req, res, parsedUrl);
  } catch (err) {
    console.error('[HTTP Error]', err);
    res.statusCode = 500;
    res.end('internal server error');
  }
});

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', async (request, socket, head) => {
  try {
    const url = new URL(request.url || '', `http://${request.headers.host || 'localhost'}`);

    // Intercept /ws endpoint for our unified realtime gateway
    if (url.pathname === '/ws') {
      // Agent identity comes only from the httpOnly session cookie (never the URL,
      // which leaks into proxy logs). `?token=` is reserved for customer room tokens.
      const cookies = parseCookie(request.headers.cookie);
      // Sockets opened from the customer domain are customer-only: never
      // attach an agent identity there, even if a cookie were present.
      const requestHost = (request.headers['x-forwarded-host'] || request.headers.host || '')
        .split(',')[0].trim().toLowerCase().split(':')[0];
      const onCustomerHost = Boolean(CUSTOMER_HOST && requestHost === CUSTOMER_HOST);
      const agentJwt = onCustomerHost ? null : cookies['auth_session'] || null;

      let user = null;
      if (agentJwt) {
        try {
          const { payload } = await jwtVerify(agentJwt, JWT_SECRET);
          if (typeof payload.userId === 'number') {
            // Revocation: account must be active and token version current
            const identity = await loadAgentIdentity(payload.userId);
            const tokenVersion = typeof payload.tv === 'number' ? payload.tv : 0;
            if (identity && identity.isActive && identity.tokenVersion === tokenVersion) {
              user = payload;
            }
          }
        } catch {
          // Invalid/expired agent cookie: continue as anonymous (customer) socket
        }
      }

      const customerToken = url.searchParams.get('token') || null;

      wss.handleUpgrade(request, socket, head, (ws) => {
        ws.user = user;
        ws.userId = user?.userId ?? null;
        ws.customerToken = customerToken;
        ws.isAlive = true;
        ws.subscribedScopes = new Set();
        wss.emit('connection', ws, request);
      });
      return;
    }

    // Pass all other upgrade requests (e.g. Next.js Turbopack HMR) to Next.js
    if (upgradeHandler) {
      upgradeHandler(request, socket, head);
    }
  } catch (err) {
    console.error('[WS Upgrade Error]', err);
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
  }
});

wss.on('connection', (ws) => {
  ws.isAlive = true;

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', async (messageRaw) => {
    try {
      const data = JSON.parse(messageRaw.toString());
      const action = data.action || data.type;
      const targetScope = data.scope || data.room;

      if (action === 'subscribe' && targetScope) {
        const authorized = await isAuthorizedForScope(ws, targetScope, data.token);
        if (authorized) {
          addToScope(targetScope, ws);
          ws.send(JSON.stringify({ type: 'subscribed', scope: targetScope }));
        } else {
          // Send standard error message frame
          ws.send(
            JSON.stringify({
              type: 'error',
              message: ws.user
                ? 'Forbidden: Insufficient permissions for this scope'
                : 'Unauthorized: Agent login or valid room token required for this scope',
              code: ws.user ? 'FORBIDDEN_SCOPE' : 'UNAUTHORIZED_SCOPE',
              scope: targetScope,
            })
          );
        }
      } else if (action === 'unsubscribe' && targetScope) {
        removeFromScope(targetScope, ws);
        ws.send(JSON.stringify({ type: 'unsubscribed', scope: targetScope }));
      } else if (action === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
    } catch {
      // Ignore malformed payloads
    }
  });

  ws.on('close', () => {
    removeClientFromAllScopes(ws);
  });

  ws.on('error', () => {
    // Handled silently
  });

  // Welcome handshake
  ws.send(
    JSON.stringify({
      type: 'connected',
      userId: ws.userId,
      occurredAt: new Date().toISOString(),
    })
  );
});

// Redis subscriber relay for multi-process / cluster broadcasting
async function startRedisSubscription() {
  try {
    const redisSub = new Redis({
      host: REDIS_HOST,
      port: REDIS_PORT,
      password: REDIS_PASSWORD,
      db: REDIS_DB,
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    });

    await redisSub.connect();
    await redisSub.subscribe(REALTIME_REDIS_CHANNEL);

    redisSub.on('message', async (channel, message) => {
      try {
        if (channel !== REALTIME_REDIS_CHANNEL) return;
        const event = JSON.parse(message);
        await dispatchRealtimeEvent({
          event,
          topicSubscriptions,
          clients: wss.clients,
          removeFromScope,
          authorize: (ws, scope) => isAuthorizedForScope(ws, scope),
        });
      } catch (err) {
        console.error('[Redis Realtime Dispatch Error]', err);
      }
    });

    console.log(`[Realtime] Redis subscriber connected to channel "${REALTIME_REDIS_CHANNEL}"`);
  } catch (error) {
    console.warn('[Realtime] Notice: Redis not reachable. Realtime server will fallback to local routing.', error.message);
  }
}

// 30s Heartbeat Ping to clean up broken connections
const heartbeatInterval = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      removeClientFromAllScopes(ws);
      ws.terminate();
    } else {
      ws.isAlive = false;
      ws.ping();
    }
  }
}, 30000);

wss.on('close', () => {
  clearInterval(heartbeatInterval);
});

server.listen(port, hostname, (err) => {
  if (err) throw err;
  console.log(`> Unified Next.js + WebSocket server listening on http://${hostname}:${port}`);
  startRedisSubscription();
});
