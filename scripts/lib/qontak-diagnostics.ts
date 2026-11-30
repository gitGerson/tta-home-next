/** Shared helpers for the `pnpm qontak:*:test` commands. */
const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
const WEBHOOK_PATH = "/api/webhooks/qontak";

export interface HttpResult {
  method: string;
  url: string;
  durationMs: number;
  status?: number;
  statusText?: string;
  requestId?: string;
  serverDate?: string;
  body?: string;
  error?: string;
}

/** Hides only our own configured tokens; everything else is left exactly as received. */
export function hideSecrets(text: string, secrets: string[]): string {
  return secrets
    .filter(Boolean)
    .reduce(
      (out, secret) =>
        out.replaceAll(secret, "[hidden]").replaceAll(encodeURIComponent(secret), "[hidden]"),
      text
    );
}

function describeError(err: unknown): string {
  const error = err as Error & { cause?: { code?: string; message?: string } };
  if (error.name === "TimeoutError" || error.name === "AbortError") return "Request timed out";
  return [error.cause?.code, error.cause?.message || error.message].filter(Boolean).join(": ");
}

/**
 * Runs existing app code and records every fetch it makes, so the real endpoint
 * and response can be shown without changing or duplicating that code.
 */
export async function captureRequests<T>(
  run: () => Promise<T>
): Promise<{ value?: T; error?: string; requests: HttpResult[] }> {
  const requests: HttpResult[] = [];
  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (input, init) => {
    const startedAt = performance.now();
    const request: HttpResult = {
      method: init?.method ?? (input instanceof Request ? input.method : "GET"),
      url: input instanceof Request ? input.url : String(input),
      durationMs: 0,
    };
    requests.push(request);
    try {
      const response = await originalFetch(input, init);
      request.status = response.status;
      request.statusText = response.statusText;
      request.requestId = response.headers.get("x-request-id") ?? undefined;
      request.serverDate = response.headers.get("date") ?? undefined;
      try {
        request.body = await response.clone().text();
      } catch (err) {
        request.error = describeError(err);
      }
      return response;
    } catch (err) {
      request.error = describeError(err);
      throw err;
    } finally {
      request.durationMs = Math.round(performance.now() - startedAt);
    }
  };

  try {
    return { value: await run(), requests };
  } catch (err) {
    return { error: describeError(err), requests };
  } finally {
    globalThis.fetch = originalFetch;
  }
}

export function resolveWebhookUrl(base: string): URL {
  const url = new URL(base);
  if (url.username || url.password) throw new Error("The webhook URL must not contain credentials.");
  const isLoopback = LOOPBACK_HOSTS.includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback)) {
    throw new Error("The webhook URL must use HTTPS (plain HTTP is only allowed for localhost).");
  }
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = path.endsWith(WEBHOOK_PATH) ? path : `${path}${WEBHOOK_PATH}`;
  url.search = "";
  url.hash = "";
  return url;
}

/**
 * The room_created test writes CRM records, so it is limited to local setups.
 * APP_ENV alone is not trusted: APP_URL and the target must be local as well.
 */
export function canRunRoomCreatedTest(
  target: URL,
  env: { APP_ENV?: string; APP_URL?: string; NODE_ENV?: string }
): boolean {
  if (env.NODE_ENV === "production") return false;
  if (!["local", "dev", "development"].includes((env.APP_ENV ?? "").trim().toLowerCase())) return false;
  try {
    return (
      LOOPBACK_HOSTS.includes(target.hostname) &&
      LOOPBACK_HOSTS.includes(new URL(env.APP_URL ?? "").hostname)
    );
  } catch {
    return false;
  }
}
