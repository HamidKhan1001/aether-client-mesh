/**
 * @fileoverview Default configuration and config factory for the Aether Client Mesh.
 * @module @aether/client-mesh/utils/config
 */

import type { MeshConfig } from '../types/index.js';

/**
 * Immutable default configuration used when no overrides are supplied.
 * Override individual fields via {@link getConfig}.
 */
export const DEFAULT_CONFIG: Readonly<MeshConfig> = Object.freeze({
  gatewayUrl: 'wss://gateway.aether.local/ws',
  sessionId: '',
  reconnectIntervalMs: 2_000,
  maxReconnectAttempts: 10,
  batchIntervalMs: 500,
  maxBatchSize: 50,
  logLevel: 'info',
} satisfies MeshConfig);

/**
 * Merges caller-supplied overrides on top of {@link DEFAULT_CONFIG} and
 * validates required fields before returning the resolved {@link MeshConfig}.
 *
 * @param overrides - Partial configuration values to apply.
 * @returns A fully resolved, immutable MeshConfig.
 * @throws {Error} When a required field is missing or invalid after merge.
 */
export function getConfig(overrides?: Partial<MeshConfig>): MeshConfig {
  const merged: MeshConfig = {
    ...DEFAULT_CONFIG,
    ...overrides,
  };

  if (!merged.gatewayUrl || !merged.gatewayUrl.startsWith('ws')) {
    throw new Error(
      `[Aether] Invalid gatewayUrl: "${merged.gatewayUrl}". Must begin with ws:// or wss://.`,
    );
  }

  if (merged.reconnectIntervalMs < 100) {
    throw new Error(
      `[Aether] reconnectIntervalMs must be >= 100ms (got ${merged.reconnectIntervalMs}).`,
    );
  }

  if (merged.maxBatchSize < 1) {
    throw new Error(
      `[Aether] maxBatchSize must be >= 1 (got ${merged.maxBatchSize}).`,
    );
  }

  if (merged.batchIntervalMs < 50) {
    throw new Error(
      `[Aether] batchIntervalMs must be >= 50ms (got ${merged.batchIntervalMs}).`,
    );
  }

  return Object.freeze(merged);
}
