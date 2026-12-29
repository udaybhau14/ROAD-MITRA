export function logInfo(message: string, meta?: Record<string, unknown>) {
  const ts = new Date().toISOString();
  if (meta) {
    console.log(`[${ts}] INFO ${message}`, JSON.stringify(meta));
  } else {
    console.log(`[${ts}] INFO ${message}`);
  }
}

export function logWarn(message: string, meta?: Record<string, unknown>) {
  const ts = new Date().toISOString();
  if (meta) {
    console.warn(`[${ts}] WARN ${message}`, JSON.stringify(meta));
  } else {
    console.warn(`[${ts}] WARN ${message}`);
  }
}

export function logError(message: string, err?: unknown) {
  const ts = new Date().toISOString();
  const detail = err instanceof Error ? err.message : String(err ?? "");
  console.error(`[${ts}] ERROR ${message}${detail ? `: ${detail}` : ""}`);
}
