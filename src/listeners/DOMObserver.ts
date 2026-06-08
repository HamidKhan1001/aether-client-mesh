/**
 * @fileoverview MutationObserver-based DOM watcher for input/textarea changes.
 * @module @aether/client-mesh/listeners/DOMObserver
 */

import type { ListenerConfig, Payload } from '../types/index.js';
import { getLogger } from '../utils/logger.js';

const logger = getLogger('DOMObserver');

/** Maximum number of characters captured from an input's value. */
const VALUE_SNIPPET_LENGTH = 120;

/** Tags whose value changes are tracked. */
const TRACKED_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * Callback invoked when a DOM mutation on a tracked element is observed.
 */
export type DOMChangeCallback = (payload: Payload) => void;

/**
 * Uses the browser `MutationObserver` API to watch `input` and `textarea`
 * elements within a subtree for attribute and characterData mutations,
 * emitting a {@link Payload} on each observed change.
 *
 * Additionally attaches an `input` event listener to the root to catch
 * value changes that MutationObserver cannot observe natively on inputs.
 *
 * @example
 * ```ts
 * const observer = new DOMObserver({ enabled: true });
 * observer.onPayload = (p) => queue.enqueue(p);
 * observer.observe(document.body);
 * ```
 */
export class DOMObserver {
  private readonly config: Readonly<ListenerConfig>;
  private mutationObserver: MutationObserver | null = null;
  private observedRoot: HTMLElement | null = null;
  private observing = false;

  /** Called with each DOM change Payload. */
  onPayload: DOMChangeCallback | null = null;

  constructor(config: ListenerConfig = { enabled: true }) {
    this.config = Object.freeze({ ...config });
  }

  /**
   * Start observing the given root element's subtree for DOM mutations
   * and input value changes.
   *
   * @param root - Root HTML element to observe (defaults to `document.body`).
   */
  observe(root: HTMLElement = document.body): void {
    if (!this.config.enabled) {
      logger.debug('DOMObserver is disabled — observe skipped.');
      return;
    }

    if (this.observing) {
      logger.warn('DOMObserver already observing. Call disconnect() first.');
      return;
    }

    this.observedRoot = root;

    // MutationObserver for attribute and subtree structural changes.
    this.mutationObserver = new MutationObserver(this._handleMutations);
    this.mutationObserver.observe(root, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: ['value', 'placeholder', 'class'],
    });

    // Input event listener covers value changes that MutationObserver misses
    // on native inputs (browsers update .value without attribute changes).
    root.addEventListener('input', this._handleInputEvent, { capture: true });

    this.observing = true;
    logger.info(`DOMObserver started on <${root.tagName}>.`);
  }

  /**
   * Disconnect the MutationObserver and remove input listeners.
   * Safe to call when not observing.
   */
  disconnect(): void {
    if (!this.observing) return;

    if (this.mutationObserver) {
      this.mutationObserver.disconnect();
      this.mutationObserver = null;
    }

    if (this.observedRoot) {
      this.observedRoot.removeEventListener('input', this._handleInputEvent, {
        capture: true,
      });
      this.observedRoot = null;
    }

    this.observing = false;
    logger.info('DOMObserver disconnected.');
  }

  /** Whether the observer is currently active. */
  get isObserving(): boolean {
    return this.observing;
  }

  // ---------------------------------------------------------------------------
  // Private
  // ---------------------------------------------------------------------------

  private readonly _handleMutations = (mutations: MutationRecord[]): void => {
    for (const mutation of mutations) {
      const target = mutation.target as HTMLElement;

      // Only track mutations on/within tracked input elements.
      if (
        mutation.type === 'attributes' &&
        TRACKED_TAGS.has(target.tagName)
      ) {
        this._emitPayload(target, `attr:${mutation.attributeName ?? 'unknown'}`);
      } else if (mutation.type === 'childList') {
        mutation.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement && TRACKED_TAGS.has(node.tagName)) {
            this._emitPayload(node, 'childList:added');
          }
        });
      }
    }
  };

  private readonly _handleInputEvent = (event: Event): void => {
    const target = event.target as HTMLElement;
    if (!TRACKED_TAGS.has(target.tagName)) return;
    this._emitPayload(target, 'input');
  };

  private _emitPayload(element: HTMLElement, trigger: string): void {
    const inputEl = element as HTMLInputElement | HTMLTextAreaElement;
    const rawValue = 'value' in inputEl ? inputEl.value : '';
    const snippet = rawValue.slice(0, VALUE_SNIPPET_LENGTH);

    const payload: Payload = {
      type: 'dom_change',
      content: `${element.tagName}:${snippet}`,
      metadata: {
        trigger,
        tagName: element.tagName,
        id: element.id || '',
        name: (inputEl as HTMLInputElement).name || '',
        valueLength: String(rawValue.length),
      },
    };

    logger.debug(
      `DOMObserver payload: tag=${element.tagName}, trigger=${trigger}, len=${rawValue.length}.`,
    );

    if (this.onPayload) {
      this.onPayload(payload);
    }
  }
}
