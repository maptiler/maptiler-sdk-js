import { config } from "../config";

/**
 * The levels the SDK logs at, from the most verbose to the least.
 * `"silent"` logs nothing.
 */
export type LogLevel = "debug" | "info" | "warn" | "error" | "silent";

type LogMethodLevel = Exclude<LogLevel, "silent">;

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
  silent: 4,
};

/**
 * The default level for each environment the SDK is built for (see `__MT_NODE_ENV__`).
 */
const ENV_DEFAULT_LEVEL: Record<string, LogLevel | undefined> = {
  development: "debug",
  test: "warn",
  production: "warn",
};

// `console.debug` is hidden behind the "Verbose" filter of Chrome's console,
// so debug messages use `console.log` to show once the level allows them.
const CONSOLE_METHOD: Record<LogMethodLevel, "log" | "info" | "warn" | "error"> = {
  debug: "log",
  info: "info",
  warn: "warn",
  error: "error",
};

/**
 * The number of times each limited message has been logged, shared by all the loggers.
 */
const logCounts = new Map<string, number>();

/**
 * The level used when `config.logLevel` is not set, which depends on the environment the SDK is built for.
 */
export function getDefaultLogLevel(): LogLevel {
  return ENV_DEFAULT_LEVEL[__MT_NODE_ENV__] ?? "warn";
}

/**
 * The level the SDK logs at: `config.logLevel` if set, else the default for the environment.
 */
export function getLogLevel(): LogLevel {
  return config.logLevel ?? getDefaultLogLevel();
}

/**
 * Forgets how many times the limited messages have been logged, so they are logged again.
 * @internal
 */
export function resetLogCounts(): void {
  logCounts.clear();
}

interface LoggerOptions {
  /** The maximum number of times a message is logged. */
  limit?: number;
  /** The key that identifies the message for the limit, the message itself when not set. */
  key?: string;
  /** Whether to log a last message that says that the limit is reached. */
  notifyLimit?: boolean;
  /** Whether to add the call stack to the messages. */
  withStack?: boolean;
}

/**
 * Logs SDK messages to the console in a standard format:
 * `[MapTiler][WARN][Scope][subScope]: message`
 *
 * Messages under the level of `config.logLevel` are not logged.
 *
 * @example
 * ```ts
 * const logger = new Logger("CubemapLayer");
 * logger.warn("Texture is undefined");
 * // [MapTiler][WARN][CubemapLayer]: Texture is undefined
 *
 * logger.scope("loadCubemapTexture").once().warn("Faces are null");
 * // [MapTiler][WARN][CubemapLayer][loadCubemapTexture]: Faces are null (only the first time)
 * ```
 * @internal
 */
export class Logger {
  private readonly scopes: readonly string[];

  private readonly options: LoggerOptions;

  constructor(scope: string | readonly string[], options: LoggerOptions = {}) {
    this.scopes = typeof scope === "string" ? [scope] : scope;
    this.options = options;
  }

  /**
   * Returns a logger that adds `name` to the scopes of this logger,
   * e.g. the name of a function in a module.
   */
  scope(name: string): Logger {
    return new Logger([...this.scopes, name], this.options);
  }

  /**
   * Returns a logger that logs each message only one time.
   * Use for messages that can be logged many times, e.g. in a render loop.
   * @param key Identifies the message, when it contains parts that change (e.g. a value) but must be logged only one time.
   */
  once(key?: string): Logger {
    return new Logger(this.scopes, { ...this.options, limit: 1, key, notifyLimit: false });
  }

  /**
   * Returns a logger that logs each message no more than `count` times.
   * The next time, it logs that no more messages will be logged, then it stops logging the message.
   * @param count The maximum number of times a message is logged.
   * @param key Identifies the message, when it contains parts that change (e.g. a value) but must be counted as one.
   */
  limit(count: number, key?: string): Logger {
    return new Logger(this.scopes, { ...this.options, limit: count, key, notifyLimit: true });
  }

  /**
   * Returns a logger that adds the call stack to its messages.
   * To add the call stack to all the messages, set `config.logStackTraces` to `true`.
   */
  withStack(): Logger {
    return new Logger(this.scopes, { ...this.options, withStack: true });
  }

  /**
   * Logs a message that helps to debug, e.g. a misuse that does not cause an error.
   * Not logged by default in production builds.
   */
  debug(message: string, ...args: unknown[]): void {
    this.log("debug", message, args);
  }

  /**
   * Logs an informative message.
   * Not logged by default in production builds.
   */
  info(message: string, ...args: unknown[]): void {
    this.log("info", message, args);
  }

  /**
   * Logs a warning.
   */
  warn(message: string, ...args: unknown[]): void {
    this.log("warn", message, args);
  }

  /**
   * Logs an error.
   */
  error(message: string, ...args: unknown[]): void {
    this.log("error", message, args);
  }

  private log(level: LogMethodLevel, message: string, args: unknown[]): void {
    // The stack is read first, so that the number of logger frames to remove is always the same
    const stack = this.options.withStack || config.logStackTraces ? new Error().stack : undefined;

    let text = message;
    const { limit } = this.options;

    // Counted whatever the level is, so that changing the level does not change which messages are limited
    if (limit !== undefined) {
      const key = `${level}|${this.scopes.join("|")}|${this.options.key ?? message}`;
      const count = logCounts.get(key) ?? 0;

      if (count > limit) return;
      logCounts.set(key, count + 1);

      if (count === limit) {
        if (!this.options.notifyLimit) return;
        text += ` (logged ${limit} times, no more will be logged)`;
      }
    }

    if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[getLogLevel()]) return;

    const prefix = `[MapTiler][${level.toUpperCase()}]${this.scopes.map((scope) => `[${scope}]`).join("")}`;
    const output: unknown[] = [`${prefix}: ${text}`, ...args];

    if (stack !== undefined) output.push(`\n${formatStack(stack)}`);

    console[CONSOLE_METHOD[level]](...output);
  }
}

/**
 * The frames of the logger in the stack: `log` and the method that called it (e.g. `warn`).
 */
const LOGGER_FRAME_COUNT = 2;

/**
 * Removes the frames of the logger from `stack`, so that it starts at the code that called the logger.
 */
function formatStack(stack: string): string {
  const lines = stack.split("\n");

  // V8 starts the stack with the error message, other engines start with the first frame
  if (lines[0]?.startsWith("Error")) lines.shift();

  return `Stack:\n${lines.slice(LOGGER_FRAME_COUNT).join("\n")}`;
}
