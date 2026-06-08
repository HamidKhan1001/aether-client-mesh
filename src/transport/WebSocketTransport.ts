/**
 * @fileoverview Resilient WebSocket transport with exponential-backoff reconnection.
 * @module @aether/client-mesh/transport/WebSocketTransport
 */

import type { TransportConfig, TransportEvent } from '../types/index.js';
import { getLogger } from '../utils/logger.js';

const logger = getLogger('WebSocketTransport');

/** Map of event name -> listener type for strong-typed EventTarget usage. */
interface TransportEventMap {
  connected: CustomEvent<void>;
  disconnected: CustomEvent<{ code: number; reason: string }>;
  error: CustomEvent<{ message: string }>;
  message: CustomEvent<{ data: string }>;
}

/**
 * Resilient WebSocket transport layer that wraps the browser-native `WebSocket`
 * API with:
 *
 * - Exponential backoff reconnection up to {@link TransportConfig.maxReconnectAttempts}.
 * - Type-safe event emission via `EventTarget`.
 * - Clean teardown on explicit `disconnect()`.
 *
 * @example
 * ```ts
 * const transport = new WebSocketTransport({
 *   gatewayUrl: 'wss://gateway.aether.local/ws',
 *   sessionId: 'abc-123',
 *   reconnectIntervalMs: 2000,
 *   maxReconnectAttempts: 10,
 * });
 *
 * transport.addEventListener('connected', () => console.log('online'));
 * transport.connect();
 * ```
 */
export class WebSocketTransport extends EventTarget {
  private readonly config: Readonly<TransportConfig>;
  private socket: WebSocket | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private explicitlyClosed = false;

  constructor(config: TransportConfig) {
    super();
    this.config = Object.freeze({ ...config });
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Open the WebSocket connection. If a connection is already open this is a
   * no-op. Reconnection attempts are reset on explicit connect calls.
   */
  connect(): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      logger.debug('connect() called but socket already open — ignoring.');
      return;
    }

    this.explicitlyClosed = false;
    this.reconnectAttempts = 0;
    this._openSocket();
  }

  /**
   * Close the WebSocket connection and cancel any pending reconnect timers.
   * After calling this method no automatic reconnection will occur.
   */
  disconnect(): void {
    this.explicitlyClosed = true;
    this._cancelReconnectTimer();

    if (this.socket) {
      logger.info('Disconnecting WebSocket.');
      this.socket.onclose = null; // prevent reconnect handler
      this.socket.onerror = null;
      this.socket.close(1000, 'Client disconnect');
      this.socket = null;
    }

    this._emit('disconnected', { code: 1000, reason: 'Client disconnect' });
  }

  /**
   * Send a raw string payload over the open socket.
   *
   * @param data - Serialised payload string.
   * @throws {Error} When the socket is not in the OPEN state.
   */
  send(data: string): void {
    if (!this.isReady()) {
      throw new Error(
        '[Aether] WebSocketTransport.send() called while socket is not OPEN.',
      );
    }
    this.socket!.send(data);
    logger.debug(`Sent ${data.length} bytes.`);
  }

  /**
   * Returns true if the underlying WebSocket is currently in the OPEN state.
   */
  isReady(): boolean {
    return this.socket !== null && this.socket.readyState === WebSocket.OPEN;
  }

  // ---------------------------------------------------------------------------
  // EventTarget typed helpers
  // ---------------------------------------------------------------------------

  /**
   * Strongly typed addEventListener override for transport events.
   */
  on<K extends TransportEvent>(
    type: K,
    listener: (evt: TransportEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void {
    this.addEventListener(
      type,
      listener as EventListenerOrEventListenerObject,
      options,
    );
  }

  /**
   * Strongly typed removeEventListener override.
   */
  off<K extends TransportEvent>(
    type: K,
    listener: (evt: TransportEventMap[K]) => void,
  ): void {
    this.removeEventListener(type, listener as EventListenerOrEventListenerObject);
  }

  // ---------------------------------------------------------------------------
  // Private internals
  // ---------------------------------------------------------------------------

  private _openSocket(): void {
    logger.info(
      `Opening WebSocket to ${this.config.gatewayUrl} (attempt ${this.reconnectAttempts + 1}).`,
    );

    try {
      this.socket = new WebSocket(this.config.gatewayUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to create WebSocket: ${msg}`);
      this._emit('error', { message: msg });
      this._scheduleReconnect();
      return;
    }

    this.socket.onopen = () => {
      logger.info('WebSocket connected.');
      this.reconnectAttempts = 0;
      this._cancelReconnectTimer();
      this._emit('connected', undefined);
    };

    this.socket.onmessage = (event: MessageEvent<string>) => {
      logger.debug(`Received message (${String(event.data).length} bytes).`);
      this._emit('message', { data: event.data });
    };

    this.socket.onerror = (event: Event) => {
      const msg = 'WebSocket error event received.';
      logger.warn(msg, event);
      this._emit('error', { message: msg });
    };

    this.socket.onclose = (event: CloseEvent) => {
      logger.warn(
        `WebSocket closed (code=${event.code}, reason="${event.reason}").`,
      );
      this.socket = null;
      this._emit('disconnected', { code: event.code, reason: event.reason });

      if (!this.explicitlyClosed) {
        this._scheduleReconnect();
      }
    };
  }

  private _scheduleReconnect(): void {
    if (this.explicitlyClosed) return;

    if (this.reconnectAttempts >= this.config.maxReconnectAttempts) {
      logger.error(
        `Max reconnect attempts (${this.config.maxReconnectAttempts}) reached. Giving up.`,
      );
      this._emit('error', { message: 'Max reconnect attempts exceeded.' });
      return;
    }

    // Exponential backoff: base * 2^attempt, capped at 30 s.
    const delay = Math.min(
      this.config.reconnectIntervalMs * Math.pow(2, this.reconnectAttempts),
      30_000,
    );

    this.reconnectAttempts += 1;
    logger.info(
      `Scheduling reconnect attempt ${this.reconnectAttempts}/${this.config.maxReconnectAttempts} in ${delay}ms.`,
    );

    this._cancelReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      this._openSocket();
    }, delay);
  }

  private _cancelReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private _emit(type: 'connected', detail: void): void;
  private _emit(type: 'disconnected', detail: { code: number; reason: string }): void;
  private _emit(type: 'error', detail: { message: string }): void;
  private _emit(type: 'message', detail: { data: string }): void;
  private _emit(type: TransportEvent, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}
