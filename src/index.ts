/**
 * @fileoverview Public API surface for the @aether/client-mesh SDK.
 *
 * @example
 * ```ts
 * import { createMeshClient } from '@aether/client-mesh';
 *
 * const client = createMeshClient({
 *   gatewayUrl: 'wss://gateway.aether.example.com/ws',
 *   sessionId: crypto.randomUUID(),
 *   logLevel: 'info',
 * });
 *
 * client.start();
 * client.attachListeners(document.body);
 * ```
 *
 * @module @aether/client-mesh
 */

export { MeshClient } from './core/MeshClient.js';
export { ConnectionManager } from './core/ConnectionManager.js';
export { BatchQueue } from './transport/BatchQueue.js';
export { WebSocketTransport } from './transport/WebSocketTransport.js';
export { KeystrokeListener } from './listeners/KeystrokeListener.js';
export { SelectionListener } from './listeners/SelectionListener.js';
export { DOMObserver } from './listeners/DOMObserver.js';
export { getConfig, DEFAULT_CONFIG } from './utils/config.js';
export { getLogger, setGlobalLogLevel } from './utils/logger.js';

export type {
  Payload,
  ContextFrame,
  AckResponse,
  TransportConfig,
  MeshConfig,
  ListenerConfig,
  ConnectionState,
  TransportEvent,
} from './types/index.js';

import { MeshClient } from './core/MeshClient.js';
import type { MeshConfig } from './types/index.js';

/**
 * Convenience factory that constructs and returns a fully configured
 * {@link MeshClient} instance without requiring a `new` expression.
 *
 * @param config - Optional partial configuration merged with defaults.
 * @returns A ready-to-use (but not yet started) MeshClient instance.
 *
 * @example
 * ```ts
 * const client = createMeshClient({ gatewayUrl: 'wss://...', sessionId: 'xyz' });
 * client.start();
 * ```
 */
export function createMeshClient(config?: Partial<MeshConfig>): MeshClient {
  return new MeshClient(config);
}
