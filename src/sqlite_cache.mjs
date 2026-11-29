import { statSync } from 'node:fs';

export function fileStamp(path) {
  try {
    const s = statSync(path, { bigint: true });
    if (!s.isFile()) return null;
    return { size: s.size, mtimeMs: Number(s.mtimeNs / 1_000_000n), key: `${s.ino}:${s.size}:${s.mtimeNs}` };
  } catch {
    return null;
  }
}

// Cache database-derived values only; settings, quotas and local clocks remain live.
export function createSqliteSnapshotCache(readSnapshot, maxEntries = 16) {
  const entries = new Map();
  function remember(path, entry) {
    entries.delete(path);
    entries.set(path, entry);
    if (entries.size > maxEntries) entries.delete(entries.keys().next().value);
  }
  return {
    health(path) {
      return entries.get(path)?.failures >= 10 ? { code: 'S4' } : null;
    },
    maxHealth() {
      for (const entry of entries.values()) {
        if (entry?.failures >= 10) return { code: 'S4' };
      }
      return null;
    },
    read(path, includeTurnMetrics = true) {
      const db = fileStamp(path);
      if (!db || db.size === 0n) {
        entries.delete(path);
        return null;
      }
      const wal = fileStamp(path + '-wal');
      const hasActiveWal = Boolean(wal && wal.size > 0n);
      const key = db.key + '|' + (hasActiveWal ? wal.key : 'no-wal');
      const cached = entries.get(path);
      const previous = cached?.includeTurnMetrics === includeTurnMetrics ? cached : null;
      if (!cached?.failures && previous?.key === key) return previous.value;
      try {
        const value = readSnapshot(path, includeTurnMetrics, { hasActiveWal });
        // Stamp BEFORE reading: a concurrent write must be retried next poll,
        // not accidentally cached as already consumed.
        remember(path, { key, includeTurnMetrics, value, failures: 0 });
        return value;
      } catch {
        // An unready/temporarily busy DB may reuse only its own last good value for the same mode.
        // Do not advance the stamp, so the next poll retries it.
        remember(path, { ...cached, failures: (cached?.failures || 0) + 1 });
        return previous?.value ?? null;
      }
    },
  };
}
