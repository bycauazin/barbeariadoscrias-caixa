/**
 * Minimal structured logger (JSON lines). The only place allowed to write to
 * the console. Log metadata only (ids, counts, timings) — never request
 * bodies, passwords, tokens or amounts typed by the user.
 */
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;
type Level = keyof typeof LEVELS;
export type LogMeta = Record<string, unknown>;

const isLevel = (value: string | undefined): value is Level => value !== undefined && Object.hasOwn(LEVELS, value);
const configured = process.env.LOG_LEVEL;
const minLevel: number = isLevel(configured) ? LEVELS[configured] : process.env.NODE_ENV === "test" ? LEVELS.error : LEVELS.info;

function serializeError(err: unknown): unknown {
  if (!(err instanceof Error)) return err;
  return { name: err.name, message: err.message, code: (err as { code?: unknown }).code, stack: err.stack };
}

function write(level: Level, message: string, meta: LogMeta = {}): void {
  if (LEVELS[level] < minLevel) return;
  const entry: Record<string, unknown> = { time: new Date().toISOString(), level, message };
  for (const [key, value] of Object.entries(meta)) entry[key] = serializeError(value);
  const line = JSON.stringify(entry);
  if (level === "error" || level === "warn") process.stderr.write(`${line}\n`);
  else process.stdout.write(`${line}\n`);
}

const logger = {
  debug: (message: string, meta?: LogMeta) => write("debug", message, meta),
  info: (message: string, meta?: LogMeta) => write("info", message, meta),
  warn: (message: string, meta?: LogMeta) => write("warn", message, meta),
  error: (message: string, meta?: LogMeta) => write("error", message, meta),
};

export default logger;
