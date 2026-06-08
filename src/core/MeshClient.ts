/**
 * @fileoverview Main orchestrator for the Aether Client Mesh SDK.
 * @module @aether/client-mesh/core/MeshClient
 */

import type { AckResponse, ContextFrame, MeshConfig, Payload } from '../types/index.js';
import { ConnectionManager } from './ConnectionManager.js';
import { BatchQueue } from '../transport/BatchQueue.js';
import { KeystrokeListener } from '../listeners/KeystrokeListener.js';
import { SelectionListener } from '../listeners/SelectionListener.js';
import { DOMObserver } from '../listeners/DOMObserver.js';
import { getLogger, setGlobalLogLevel } from '../utils/logger.js';
import { getConfig } from '../utils/config.js';

const logger = getLogger('MeshClient');

/**
 * Callback type for ACK events exposed to host application consumers.
 */
export type AckHandler = (ack: AckResponse) => void;

/**
 * Top-level orchestrator that wires together the batch queue, connection
 * manager, and DOM listeners into a cohesive data pipeline:
 *
 * ```
 * Listeners → BatchQueue → ConnectionManager → Gateway
 * ```
 *
 * @example
 * ```ts
 * import { createMeshClient } from '@aether/client-mesh';
 *
 * const client = createMeshClient({
 *   gatewayUrl: 'wss://gateway.aether.example.com/ws',
 *   sessionId: crypto.randomUUID(),
 * });
 *
 * client.start();
 * client.attachListeners(document.body);
 * ```
 */
export class MeshClient {
  private readonly config: Readonly<MeshConfig>;
  private readonly connectionManager: ConnectionManager;
  private readonly batchQueue: BatchQueue<Payload>;
  private readonly keystrokeListener: KeystrokeListener;
  private readonly selectionListener: SelectionListener;
  private readonly domObserver: DOMObserver;

  private running = false;
  private framesSent = 0;

  /** Optional callback invoked for every ACK received from the gateway. */
  onAck: AckHandler | null = null;

  constructor(config?: Partial<MeshConfig>) {
    this.config = getConfig(config);

    // Propagate log level to all registered loggers.
    setGlobalLogLevel(this.config.logLevel);

    this.connectionManager = new ConnectionManager(this.config);
    this.connectionManager.onAck = (ack) => {
      logger.info(
        `ACK: status=${ack.status}, processedFrames=${ack.processedFrames}, ts=${ack.ts}.`,
      );
      if (this.onAck) this.onAck(ack);
    };

    this.batchQueue = new BatchQueue<Payload>({
      maxSize: this.config.maxBatchSize,
      flushIntervalMs: this.config.batchIntervalMs,
      onFlush: (payloads) => this._sendBatch(payloads),
    });

    this.keystrokeListener = new KeystrokeListener({ enabled: true, debounceMs: 150 });
    this.keystrokeListener.onPayload = (p) => this.batchQueue.enqueue(p);

    this.selectionListener = new SelectionListener({ enabled: true });
    this.selectionListener.onPayload = (p) => this.batchQueue.enqueue(p);

    this.domObserver = new DOMObserver({ enabled: true });
    this.domObserver.onPayload = (p) => this.batchQueue.enqueue(p);
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Start the MeshClient: open the WebSocket connection and begin the batch
   * flush interval.
   *
   * Calling start on an already-running client is a no-op.
   */
  start(): void {
    if (this.running) {
      logger.warn('MeshClient.start() called but client is already running.');
      return;
    }

    this.running = true;
    logger.info(
      `MeshClient starting (sessionId=${this.config.sessionId}, gateway=${this.config.gatewayUrl}).`,
    );

    this.connectionManager.connect();
    this.batchQueue.start();
    logger.info('MeshClient started.');
  }

  /**
   * Stop the MeshClient: detach all listeners, drain any remaining batch
   * queue contents, and close the WebSocket connection.
   */
  stop(): void {
    if (!this.running) {
      logger.warn('MeshClient.stop() called but client is not running.');
      return;
    }

    logger.info('MeshClient stopping...');

    // Detach listeners first to stop new payloads entering the queue.
    this._detachAllListeners();

    // Drain remaining items before closing.
    const remaining = this.batchQueue.size;
    if (remaining > 0) {
      logger.info(`Flushing ${remaining} remaining item(s) before shutdown.`);
      this.batchQueue.flush();
    }

    this.batchQueue.stop();
    this.connectionManager.disconnect();
    this.running = false;
    logger.info(`MeshClient stopped. Total frames sent: ${this.framesSent}.`);
  }

  /**
   * Attach all DOM listeners to the given root element (or `document.body`
   * if omitted). Safe to call before or after {@link start}.
   *
   * @param target - Root element for DOM observation and keystroke capture.
   */
  attachListeners(target: HTMLElement = document.body): void {
    logger.info(`Attaching listeners to <${target.tagName}>.`);
    this.keystrokeListener.attach(target);
    this.selectionListener.attach();
    this.domObserver.observe(target);
  }

  /**
   * Returns the current connection state from the ConnectionManager.
   */
  getConnectionState(): string {
    return this.connectionManager.getState();
  }

  /**
   * Total number of ContextFrames transmitted to the gateway since start().
   */
  getFramesSent(): number {
    return this.framesSent;
  }

  /**
   * Whether the client is currently started.
   */
  get isRunning(): boolean {
    return this.running;
  }

  // ---------------------------------------------------------------------------
  // Private
  // ---------------------------------------------------------------------------

  private _sendBatch(payloads: Payload[]): void {
    if (payloads.length === 0) return;

    if (!this.connectionManager.isConnected()) {
      logger.warn(
        `Dropping batch of ${payloads.length} payload(s) — not connected (state=${this.connectionManager.getState()}).`,
      );
      return;
    }

    const frame: ContextFrame = {
      sessionId: this.config.sessionId,
      sourceApp: typeof window !== 'undefined'
        ? window.location?.hostname ?? 'unknown'
        : 'unknown',
      timestamp: Date.now(),
      payloads,
    };

    try {
      this.connectionManager.sendFrame(frame);
      this.framesSent += 1;
      logger.debug(
        `Frame #${this.framesSent} sent with ${payloads.length} payload(s).`,
      );
    } catch (err) {
      logger.error('Failed to send frame.', err);
    }
  }

  private _detachAllListeners(): void {
    this.keystrokeListener.detach();
    this.selectionListener.detach();
    this.domObserver.disconnect();
    logger.debug('All listeners detached.');
  }
}
