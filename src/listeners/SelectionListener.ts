/**
 * @fileoverview Text-selection listener that emits Payload objects on meaningful selections.
 * @module @aether/client-mesh/listeners/SelectionListener
 */

import type { ListenerConfig, Payload } from '../types/index.js';
import { getLogger } from '../utils/logger.js';

const logger = getLogger('SelectionListener');

/** Minimum selection character length before a Payload is emitted. */
const MIN_SELECTION_LENGTH = 3;

/**
 * Callback invoked when a qualifying text selection Payload is produced.
 */
export type SelectionCallback = (payload: Payload) => void;

/**
 * Watches the document `selectionchange` event and emits a {@link Payload}
 * whenever the user selects more than {@link MIN_SELECTION_LENGTH} characters.
 *
 * @example
 * ```ts
 * const listener = new SelectionListener({ enabled: true });
 * listener.onPayload = (p) => queue.enqueue(p);
 * listener.attach();
 * ```
 */
export class SelectionListener {
  private readonly config: Readonly<ListenerConfig>;
  private attached = false;

  /** Called with each qualifying selection Payload. */
  onPayload: SelectionCallback | null = null;

  constructor(config: ListenerConfig = { enabled: true }) {
    this.config = Object.freeze({ ...config });
  }

  /**
   * Attach the `selectionchange` listener to `document`.
   * No-op when already attached or when the listener is disabled.
   */
  attach(): void {
    if (!this.config.enabled) {
      logger.debug('SelectionListener is disabled — attach skipped.');
      return;
    }

    if (this.attached) {
      logger.warn('SelectionListener already attached. Call detach() first.');
      return;
    }

    document.addEventListener('selectionchange', this._handleSelectionChange);
    this.attached = true;
    logger.info('SelectionListener attached.');
  }

  /**
   * Remove the `selectionchange` listener from `document`.
   * Safe to call when not attached.
   */
  detach(): void {
    if (!this.attached) return;

    document.removeEventListener('selectionchange', this._handleSelectionChange);
    this.attached = false;
    logger.info('SelectionListener detached.');
  }

  /** Whether the listener is currently active. */
  get isAttached(): boolean {
    return this.attached;
  }

  // ---------------------------------------------------------------------------
  // Private
  // ---------------------------------------------------------------------------

  private readonly _handleSelectionChange = (): void => {
    const selection = window.getSelection();
    if (!selection) return;

    const selectedText = selection.toString();
    if (selectedText.length <= MIN_SELECTION_LENGTH) return;

    const anchorNode = selection.anchorNode;
    const metadata: Record<string, string> = {
      length: String(selectedText.length),
      rangeCount: String(selection.rangeCount),
    };

    if (anchorNode?.parentElement) {
      metadata['sourceTag'] = anchorNode.parentElement.tagName;
    }

    const payload: Payload = {
      type: 'selection',
      content: selectedText,
      metadata,
    };

    logger.debug(`Emitting selection payload (${selectedText.length} chars).`);

    if (this.onPayload) {
      this.onPayload(payload);
    }
  };
}
