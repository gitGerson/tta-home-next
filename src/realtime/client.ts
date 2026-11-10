import { type RealtimeEvent, type ClientMessage, type ServerMessage } from "./contracts";

export type ConnectionState = "CONNECTING" | "CONNECTED" | "RECONNECTING" | "OFFLINE";

/** Close code used by the gateway when an agent session is revoked. */
export const WS_CLOSE_SESSION_REVOKED = 4401;
export type EventListener<T = unknown> = (event: RealtimeEvent<T>) => void;
export type StateListener = (state: ConnectionState) => void;

class RealtimeClient {
  private socket: WebSocket | null = null;
  private state: ConnectionState = "OFFLINE";
  private scopes = new Set<string>();
  private scopeTokens = new Map<string, string>();
  private listeners = new Map<string, Set<EventListener>>();
  private stateListeners = new Set<StateListener>();
  private revokedListeners = new Map<string, Set<(scope: string) => void>>();
  private sessionRevoked = false;
  private processedEventIds = new Set<string>();
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private readonly maxReconnectDelay = 10000;
  private readonly baseReconnectDelay = 1000;
  private url: string = "";

  constructor() {
    if (typeof window !== "undefined") {
      this.url = this.getWsUrl();
    }
  }

  private getWsUrl(): string {
    if (typeof window === "undefined") return "";
    const configuredUrl = process.env.NEXT_PUBLIC_WS_URL;
    if (configuredUrl && !configuredUrl.includes(":4001")) {
      return configuredUrl;
    }
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${window.location.host}/ws`;
  }

  public connect(): void {
    if (typeof window === "undefined" || this.socket || this.sessionRevoked) return;

    this.url = this.getWsUrl();
    if (!this.url) return;

    this.setState(this.reconnectAttempts > 0 ? "RECONNECTING" : "CONNECTING");

    try {
      this.socket = new WebSocket(this.url);

      this.socket.onopen = () => {
        this.reconnectAttempts = 0;
        this.setState("CONNECTED");
        // Resubscribe to active scopes with their auth tokens
        for (const scope of this.scopes) {
          const token = this.scopeTokens.get(scope);
          this.send({ action: "subscribe", scope, token });
        }
      };

      this.socket.onmessage = (event) => {
        try {
          const msg: ServerMessage = JSON.parse(event.data);
          this.handleServerMessage(msg);
        } catch (err) {
          console.error("[RealtimeClient] Failed to parse message:", err);
        }
      };

      this.socket.onclose = (closeEvent) => {
        this.socket = null;
        this.setState("OFFLINE");
        // 4401 = agent session revoked (account disabled / signed out everywhere)
        if (closeEvent.code === WS_CLOSE_SESSION_REVOKED) {
          this.sessionRevoked = true;
          if (!window.location.pathname.startsWith("/c/")) {
            window.location.replace(new URL("/login", window.location.origin).toString());
          }
          return;
        }
        this.scheduleReconnect();
      };

      this.socket.onerror = () => {
        // Socket error; close to trigger reconnect backoff quietly
        if (this.socket) {
          this.socket.close();
        }
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private handleServerMessage(msg: ServerMessage): void {
    if (msg.type === "unsubscribed" && msg.reason === "access_revoked") {
      // Server removed us (e.g. chat transferred away). Forget the scope so a
      // reconnect does not resubscribe, then let interested views react.
      this.scopes.delete(msg.scope);
      this.scopeTokens.delete(msg.scope);
      const revokedListeners = this.revokedListeners.get(msg.scope);
      if (revokedListeners) {
        for (const listener of revokedListeners) listener(msg.scope);
      }
      return;
    }

    if (msg.type === "event" && msg.event) {
      const { eventId, scope } = msg.event;
      // Client-side deduplication
      if (this.processedEventIds.has(eventId)) {
        return;
      }
      this.processedEventIds.add(eventId);

      // Limit memory size of processed IDs cache
      if (this.processedEventIds.size > 2000) {
        const first = this.processedEventIds.values().next().value;
        if (first) this.processedEventIds.delete(first);
      }

      // Dispatch to scope listeners
      const scopeListeners = this.listeners.get(scope);
      if (scopeListeners) {
        for (const listener of scopeListeners) {
          listener(msg.event);
        }
      }
    }
  }

  public subscribe<T = unknown>(
    scope: string,
    listener: EventListener<T>,
    token?: string
  ): () => void {
    this.scopes.add(scope);
    if (token) {
      this.scopeTokens.set(scope, token);
    }

    if (!this.listeners.has(scope)) {
      this.listeners.set(scope, new Set());
    }
    this.listeners.get(scope)!.add(listener as EventListener);

    if (this.state === "CONNECTED") {
      this.send({ action: "subscribe", scope, token: token || this.scopeTokens.get(scope) });
    } else if (this.state === "OFFLINE") {
      this.connect();
    }

    return () => {
      const scopeListeners = this.listeners.get(scope);
      if (scopeListeners) {
        scopeListeners.delete(listener as EventListener);
        if (scopeListeners.size === 0) {
          this.listeners.delete(scope);
          this.scopes.delete(scope);
          this.scopeTokens.delete(scope);
          if (this.state === "CONNECTED") {
            this.send({ action: "unsubscribe", scope });
          }
        }
      }
    };
  }

  /**
   * Notified when the server revokes this client's access to a scope.
   */
  public onRevoked(scope: string, listener: (scope: string) => void): () => void {
    if (!this.revokedListeners.has(scope)) {
      this.revokedListeners.set(scope, new Set());
    }
    this.revokedListeners.get(scope)!.add(listener);
    return () => {
      const set = this.revokedListeners.get(scope);
      if (!set) return;
      set.delete(listener);
      if (set.size === 0) this.revokedListeners.delete(scope);
    };
  }

  public onStateChange(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => this.stateListeners.delete(listener);
  }

  private setState(newState: ConnectionState): void {
    this.state = newState;
    for (const listener of this.stateListeners) {
      listener(newState);
    }
  }

  private send(msg: ClientMessage): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(msg));
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;

    this.reconnectAttempts++;
    // Exponential backoff with jitter
    const delay = Math.min(
      this.baseReconnectDelay * Math.pow(1.5, this.reconnectAttempts) + Math.random() * 500,
      this.maxReconnectDelay
    );

    this.setState("RECONNECTING");
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  public getState(): ConnectionState {
    return this.state;
  }

  public isConnected(): boolean {
    return this.state === "CONNECTED";
  }

  public disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.setState("OFFLINE");
  }
}

// Global shared client instance for the browser session
export const realtimeClient = new RealtimeClient();
