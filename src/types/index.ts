/**
 * @fileoverview Shared types and interfaces for the Aether Client Mesh SDK.
 * @module @aether/client-mesh/types
 */

/**
 * A discrete unit of captured context data.
 */
export interface Payload {
  /** Discriminator for the payload source/kind. */
  type: string;
  /** The raw captured content string. */
  content: string;
  /** Optional key/value metadata attached to the payload. */
  metadata?: Record<string, string>;
}

/**
 * A batched envelope of payloads emitted from a single session.
 */
export interface ContextFrame {
  /** Unique identifier for the active client session. */
  sessionId: string;
  /** Human-readable label for the originating application or tab. */
  sourceApp: string;
  /** Unix epoch milliseconds at frame creation time. */
  timestamp: number;
  /** Ordered list of payloads captured within this batch window. */
  payloads: Payload[];
}

/**
 * Server acknowledgement returned after a ContextFrame is processed.
 */
export interface AckResponse {
  /** Processing status returned by the gateway. */
  status: 'ACK' | 'REJECTED';
  /** Echo of the originating session ID. */
  sessionId: string;
  /** Number of frames successfully processed by the server. */
  processedFrames: number;
  /** Server-side Unix epoch milliseconds at time of acknowledgement. */
  ts: number;
}

/**
 * Low-level WebSocket transport configuration.
 */
export interface TransportConfig {
  /** Fully qualified WebSocket URL of the Aether gateway. */
  gatewayUrl: string;
  /** Session identifier forwarded in every frame. */
  sessionId: string;
  /** Milliseconds to wait before attempting reconnection. */
  reconnectIntervalMs: number;
  /** Maximum number of reconnection attempts before giving up. */
  maxReconnectAttempts: number;
}

/**
 * Full mesh client configuration, extending transport settings with
 * batching and logging controls.
 */
export interface MeshConfig extends TransportConfig {
  /** Interval in milliseconds at which the batch queue is flushed. */
  batchIntervalMs: number;
  /** Maximum number of payloads per ContextFrame before an early flush. */
  maxBatchSize: number;
  /** Minimum severity level for emitted log messages. */
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

/**
 * Per-listener feature flag and debounce configuration.
 */
export interface ListenerConfig {
  /** Whether this listener is actively attached. */
  enabled: boolean;
  /** Optional debounce window in milliseconds for high-frequency events. */
  debounceMs?: number;
}

/**
 * Connection state machine states for the ConnectionManager.
 */
export type ConnectionState =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING';

/**
 * Event names emitted by WebSocketTransport.
 */
export type TransportEvent = 'connected' | 'disconnected' | 'error' | 'message';
