/**
 * @fileoverview WebSocket connection lifecycle manager with state machine.
 * @module @aether/client-mesh/core/ConnectionManager
 */

import type {
  AckResponse,
  ConnectionState,
  ContextFrame,
  TransportConfig,
} from '../types/index.js';
import { WebSocketTransport } from '../transport/WebSocketTransport.js';
import { getLogger } from '../utils/logger.js';

const logger = getLogger('ConnectionManager');

/**
 * Callback invoked when the gateway returns an {@link AckResponse}.
 */
export type AckCallback = (ack: AckResponse) => void;

/**
 * Callback invoked when the connection state changes.
 */
export type StateChangeCallback = (
  previous: ConnectionState,
  next: ConnectionState,
) => void;

/**
 * Manages the full lifecycle of a {@link WebSocketTransport}, including state
 * transitions through the canonical state machine:
 *
 * ```
 * DISCONNECTED → CONNECTING → CONNECTED → RECONNECTING → CONNECTING → …
 *                                      ↘ DISCONNECTED (explicit stop)
 * ```
 *
 * Consumers call {@link sendFrame} to transmit serialised {@link ContextFrame}
 * objects and register {@link onAck} to handle server acknowledgements.
 */
export class ConnectionManager {
  private readonly transport: WebSocketTransport;
  private state: ConnectionState = 'DISCONNECTED';

  /** Invoked on every inbound AckResponse from the gateway. */
  onAck: AckCallback | null = null;

  /** Invoked whenever the connection state changes. */
  onStateChange: StateChangeCallback | null = null;

  constructor(config: TransportConfig) {
    this.transport = new WebSocketTransport(config);
    this._bindTransportEvents();
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Initiate the WebSocket connection.
   * Transitions: DISCONNECTED → CONNECTING.
   */
  connect(): void {
    if (this.state !== 'DISCONNECTED') {
      logger.warn(`connect() called in state "${this.state}" — ignoring.`);
      return;
    }

    this._transition('CONNECTING');
    this.transport.connect();
  }

  /**
   * Disconnect the WebSocket transport and reset state to DISCONNECTED.
   */
  disconnect(): void {
    this._transition('DISCONNECTED');
    this.transport.disconnect();
  }

  /**
   * Serialise and transmit a {@link ContextFrame} to the gateway.
   *
   * @param frame - The context frame to send.
   * @throws {Error} If the transport is not in the CONNECTED state.
   */
  sendFrame(frame: ContextFrame): void {
    if (this.state !== 'CONNECTED') {
      throw new Error(
        `[Aether] Cannot sendFrame in state "${this.state}". Wait for CONNECTED.`,
      );
    }

    const serialised = JSON.stringify(frame);
    this.transport.send(serialised);
    logger.debug(
      `sendFrame: sessionId=${frame.sessionId}, payloads=${frame.payloads.length}.`,
    );
  }

  /**
   * Returns the current connection state.
   */
  getState(): ConnectionState {
    return this.state;
  }

  /**
   * Returns true when the transport is CONNECTED and ready to send frames.
   */
  isConnected(): boolean {
    return this.state === 'CONNECTED';
  }

  // ---------------------------------------------------------------------------
  // Private
  // ---------------------------------------------------------------------------

  private _bindTransportEvents(): void {
    this.transport.on('connected', () => {
      logger.info('Transport connected.');
      this._transition('CONNECTED');
    });

    this.transport.on('disconnected', (evt) => {
      const { code, reason } = evt.detail;
      logger.warn(`Transport disconnected (code=${code}, reason="${reason}").`);

      if (this.state === 'CONNECTED') {
        // Unexpected disconnect — transport will attempt reconnect internally.
        this._transition('RECONNECTING');
      }
    });

    this.transport.on('error', (evt) => {
      logger.error(`Transport error: ${evt.detail.message}`);

      if (this.state !== 'DISCONNECTED') {
        this._transition('RECONNECTING');
      }
    });

    this.transport.on('message', (evt) => {
      this._handleMessage(evt.detail.data);
    });
  }

  private _handleMessage(raw: string): void {
    let ack: AckResponse;

    try {
      ack = JSON.parse(raw) as AckResponse;
    } catch {
      logger.warn(`Received non-JSON message from gateway: ${raw.slice(0, 80)}`);
      return;
    }

    if (!ack.status || !ack.sessionId) {
      logger.warn('Received malformed AckResponse — missing required fields.');
      return;
    }

    logger.debug(
      `ACK received: status=${ack.status}, sessionId=${ack.sessionId}, frames=${ack.processedFrames}.`,
    );

    if (this.onAck) {
      this.onAck(ack);
    }
  }

  private _transition(next: ConnectionState): void {
    if (this.state === next) return;

    const previous = this.state;
    this.state = next;
    logger.info(`State: ${previous} → ${next}`);

    if (this.onStateChange) {
      this.onStateChange(previous, next);
    }
  }
}
