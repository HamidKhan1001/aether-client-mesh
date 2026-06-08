/**
 * @fileoverview Debounced keystroke listener that emits Payload objects.
 * @module @aether/client-mesh/listeners/KeystrokeListener
 */

import type { ListenerConfig, Payload } from '../types/index.js';
import { getLogger } from '../utils/logger.js';

const logger = getLogger('KeystrokeListener');

/** Default debounce window when none is supplied via config. */
const DEFAULT_DEBOUNCE_MS = 150;

/**
 * Callback invoked with a captured keystroke Payload.
 */
export type KeystrokeCallback = (payload: Payload) => void;

/**
 * Attaches a debounced `keydown` event listener to the supplied `EventTarget`
 * and converts each keystroke into a structured {@link Payload}.
 *
 * @example
 * ```ts
 * const listener = new KeystrokeListener({ enabled: true, debounceMs: 100 });
 * listener.onPayload = (p) => queue.enqueue(p);
 * listener.attach(document);
 * ```
 */
export class KeystrokeListener {
  private readonly config: Readonly<ListenerConfig>;
  private target: EventTarget | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingPayload: Payload | null = null;
  private attached = false;

  /** Called with each debounced keystroke Payload. */
  onPayload: KeystrokeCallback | null = null;

  constructor(config: ListenerConfig = { enabled: true }) {
    this.config = Object.freeze({ ...config });
  }

  /**
   * Attach the listener to the given `EventTarget` (e.g. `document`, a
   * specific `<input>` element, or a shadow root).
   *
   * @param target - The DOM EventTarget to observe.
   */
  attach(target: EventTarget): void {
    if (!this.config.enabled) {
      logger.debug('KeystrokeListener is disabled — attach skipped.');
      return;
    }

    if (this.attached) {
      logger.warn('KeystrokeListener already attached. Call detach() first.');
      return;
    }

    this.target = target;
    target.addEventListener('keydown', this._handleKeydown);
    this.attached = true;
    logger.info('KeystrokeListener attached.');
  }

  /**
   * Remove the event listener and cancel any pending debounce timer.
   * Safe to call when not attached.
   */
  detach(): void {
    if (!this.attached || !this.target) return;

    this.target.removeEventListener('keydown', this._handleKeydown);
    this._cancelDebounce();
    this.target = null;
    this.attached = false;
    logger.info('KeystrokeListener detached.');
  }

  /** Whether the listener is currently attached. */
  get isAttached(): boolean {
    return this.attached;
  }

  // ---------------------------------------------------------------------------
  // Private
  // ---------------------------------------------------------------------------

  private readonly _handleKeydown = (event: Event): void => {
    const kbEvent = event as KeyboardEvent;

    const payload: Payload = {
      type: 'keystroke',
      content: kbEvent.key,
      metadata: {
        code: kbEvent.code,
        ctrlKey: String(kbEvent.ctrlKey),
        shiftKey: String(kbEvent.shiftKey),
        altKey: String(kbEvent.altKey),
        metaKey: String(kbEvent.metaKey),
      },
    };

    this._debounce(payload);
  };

  private _debounce(payload: Payload): void {
    this.pendingPayload = payload;

    const debounceMs =
      this.config.debounceMs !== undefined
        ? this.config.debounceMs
        : DEFAULT_DEBOUNCE_MS;

    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = setTimeout(() => {
      if (this.pendingPayload && this.onPayload) {
        logger.debug(`Emitting keystroke payload: key="${this.pendingPayload.content}".`);
        this.onPayload(this.pendingPayload);
      }
      this.pendingPayload = null;
      this.debounceTimer = null;
    }, debounceMs);
  }

  private _cancelDebounce(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.pendingPayload = null;
  }
}
