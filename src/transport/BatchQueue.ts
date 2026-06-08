/**
 * @fileoverview Generic size-and-interval-bounded batch queue.
 * @module @aether/client-mesh/transport/BatchQueue
 */

import { getLogger } from '../utils/logger.js';

const logger = getLogger('BatchQueue');

/**
 * Callback invoked synchronously when the queue is flushed, either due to
 * reaching {@link maxSize} or the auto-flush interval firing.
 */
export type FlushCallback<T> = (items: T[]) => void;

/** Options for constructing a {@link BatchQueue}. */
export interface BatchQueueOptions<T> {
  /** Maximum number of items before triggering an automatic flush. */
  maxSize: number;
  /** Interval in milliseconds for time-based auto-flush. */
  flushIntervalMs: number;
  /** Callback invoked with the drained items on every flush. */
  onFlush: FlushCallback<T>;
}

/**
 * Thread-safe (single-threaded JS) generic batching queue that accumulates
 * items and drains them either when the batch reaches {@link maxSize} or when
 * the periodic flush interval fires — whichever comes first.
 *
 * @typeParam T - The type of items stored in the queue.
 *
 * @example
 * ```ts
 * const queue = new BatchQueue<Payload>({
 *   maxSize: 50,
 *   flushIntervalMs: 500,
 *   onFlush: (items) => transport.send(JSON.stringify(items)),
 * });
 * queue.start();
 * queue.enqueue({ type: 'keystroke', content: 'a' });
 * ```
 */
export class BatchQueue<T> {
  private readonly maxSize: number;
  private readonly flushIntervalMs: number;
  private readonly onFlushCallback: FlushCallback<T>;

  private buffer: T[] = [];
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private running = false;

  constructor(options: BatchQueueOptions<T>) {
    if (options.maxSize < 1) {
      throw new RangeError('BatchQueue maxSize must be >= 1');
    }
    if (options.flushIntervalMs < 10) {
      throw new RangeError('BatchQueue flushIntervalMs must be >= 10ms');
    }

    this.maxSize = options.maxSize;
    this.flushIntervalMs = options.flushIntervalMs;
    this.onFlushCallback = options.onFlush;
  }

  /**
   * Start the periodic auto-flush timer.
   * Must be called before enqueueing items for the interval to be active.
   * Calling start on an already-running queue is a no-op.
   */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.intervalHandle = setInterval(() => {
      if (this.buffer.length > 0) {
        logger.debug(`Interval flush triggered with ${this.buffer.length} item(s).`);
        this.flush();
      }
    }, this.flushIntervalMs);
    logger.debug(`BatchQueue started (maxSize=${this.maxSize}, interval=${this.flushIntervalMs}ms).`);
  }

  /**
   * Stop the auto-flush timer.
   * Pending items in the buffer are NOT flushed automatically; call
   * {@link flush} explicitly if a final drain is needed.
   */
  stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.intervalHandle !== null) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
    logger.debug('BatchQueue stopped.');
  }

  /**
   * Add a single item to the buffer. If the buffer reaches {@link maxSize}
   * after insertion, a synchronous size-triggered flush occurs immediately.
   *
   * @param item - Item to enqueue.
   */
  enqueue(item: T): void {
    this.buffer.push(item);
    logger.debug(`Enqueued item. Buffer size: ${this.buffer.length}/${this.maxSize}.`);

    if (this.buffer.length >= this.maxSize) {
      logger.debug('Max batch size reached — triggering size flush.');
      this.flush();
    }
  }

  /**
   * Drain the buffer synchronously, invoking the {@link onFlush} callback
   * with a snapshot of all current items.
   *
   * @returns The items that were flushed. Returns an empty array if the
   *   buffer was already empty.
   */
  flush(): T[] {
    if (this.buffer.length === 0) {
      return [];
    }

    const items = this.buffer.splice(0, this.buffer.length);
    logger.debug(`Flushing ${items.length} item(s).`);

    try {
      this.onFlushCallback(items);
    } catch (err) {
      logger.error('onFlush callback threw an error.', err);
    }

    return items;
  }

  /**
   * Current number of items waiting in the buffer.
   */
  get size(): number {
    return this.buffer.length;
  }

  /**
   * Whether the auto-flush interval is currently active.
   */
  get isRunning(): boolean {
    return this.running;
  }
}
