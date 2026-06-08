/**
 * @fileoverview Structured levelled logger for the Aether Client Mesh SDK.
 * @module @aether/client-mesh/utils/logger
 */

/** Ordered numeric severity levels used for threshold comparisons. */
const LEVEL_ORDER = { debug: 0, info: 1, warn: 2, error: 3 } as const;

/** Valid log level string literals. */
export type LogLevel = keyof typeof LEVEL_ORDER;

/**
 * Minimal structured logger that prefixes every message with an ISO timestamp
 * and an [Aether:<name>] tag.
 *
 * Instances should be obtained via the {@link getLogger} singleton factory to
 * avoid duplicate logger objects for the same named subsystem.
 */
export class Logger {
  private readonly name: string;
  private level: LogLevel;

  constructor(name: string, level: LogLevel = 'info') {
    this.name = name;
    this.level = level;
  }

  /** Change the active log level at runtime. */
  setLevel(level: LogLevel): void {
    this.level = level;
  }

  /** Returns the active log level. */
  getLevel(): LogLevel {
    return this.level;
  }

  private shouldLog(msgLevel: LogLevel): boolean {
    return LEVEL_ORDER[msgLevel] >= LEVEL_ORDER[this.level];
  }

  private format(msgLevel: LogLevel, message: string): string {
    const ts = new Date().toISOString();
    return `${ts} [Aether:${this.name}] [${msgLevel.toUpperCase()}] ${message}`;
  }

  /** Emit a debug-level message. No-op when level is above debug. */
  debug(message: string, ...args: unknown[]): void {
    if (this.shouldLog('debug')) {
      console.debug(this.format('debug', message), ...args);
    }
  }

  /** Emit an info-level message. */
  info(message: string, ...args: unknown[]): void {
    if (this.shouldLog('info')) {
      console.info(this.format('info', message), ...args);
    }
  }

  /** Emit a warn-level message. */
  warn(message: string, ...args: unknown[]): void {
    if (this.shouldLog('warn')) {
      console.warn(this.format('warn', message), ...args);
    }
  }

  /** Emit an error-level message. */
  error(message: string, ...args: unknown[]): void {
    if (this.shouldLog('error')) {
      console.error(this.format('error', message), ...args);
    }
  }
}

/** Module-level registry of named Logger singletons. */
const loggerRegistry = new Map<string, Logger>();

/**
 * Retrieves an existing Logger for the given name or creates a new one.
 *
 * @param name - Subsystem name embedded in every log line.
 * @param level - Initial log level (only applied when creating a new instance).
 * @returns The singleton Logger for that name.
 */
export function getLogger(name: string, level: LogLevel = 'info'): Logger {
  if (!loggerRegistry.has(name)) {
    loggerRegistry.set(name, new Logger(name, level));
  }
  return loggerRegistry.get(name)!;
}

/**
 * Updates the log level for every registered Logger instance.
 * Useful for global level changes triggered by the MeshClient config.
 */
export function setGlobalLogLevel(level: LogLevel): void {
  for (const logger of loggerRegistry.values()) {
    logger.setLevel(level);
  }
}
