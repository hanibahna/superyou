// Tiny Redis client over Upstash's REST API (no SDK needed).
// On Vercel: Storage → Create → Upstash (Redis). The integration adds
// KV_REST_API_URL / KV_REST_API_TOKEN automatically. UPSTASH_REDIS_REST_* also works.
// Without those variables everything is kept in memory (local dev only — not persistent).

const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

export const dbConfigured = Boolean(url && token);

type Cmd = (string | number)[];

// Marketplace copy (NEXT_PUBLIC_MARKET_MODE=1): every key lives under its own prefix in the shared database,
// so the copy never reads or changes the live shop's data. Only liveRead (read-only, used once to copy the
// catalogue) sees the live keys.
export const KEY_PREFIX = process.env.NEXT_PUBLIC_MARKET_MODE === "1" ? "mk:" : "";
const ALL_KEYS = new Set(["MGET", "DEL", "EXISTS", "UNLINK", "TOUCH", "RENAME", "SUNION", "SINTER", "PFCOUNT"]);
const NO_KEY = new Set(["PING", "INFO", "DBSIZE", "TIME", "ECHO"]);
const BLOCKED = new Set(["FLUSHDB", "FLUSHALL", "KEYS", "SCAN", "EVAL", "EVALSHA", "SCRIPT", "CONFIG", "SWAPDB", "MOVE", "MIGRATE"]);
function scoped(cmd: Cmd): Cmd {
  if (!KEY_PREFIX) return cmd;
  const op = String(cmd[0]).toUpperCase();
  if (BLOCKED.has(op)) throw new Error(`${op} is not allowed in the marketplace copy`);
  if (NO_KEY.has(op) || cmd.length < 2) return cmd;
  if (ALL_KEYS.has(op)) return [cmd[0], ...cmd.slice(1).map((k) => KEY_PREFIX + String(k))];
  if (op === "MSET") return [cmd[0], ...cmd.slice(1).map((v, i) => (i % 2 === 0 ? KEY_PREFIX + String(v) : v))];
  return [cmd[0], KEY_PREFIX + String(cmd[1]), ...cmd.slice(2)];
}

/** Marketplace copy only: read a key of the live shop (read commands only). */
export async function liveRead<T>(cmd: Cmd): Promise<T> {
  if (!["GET", "HSCAN", "HLEN", "HGET", "MGET", "HGETALL"].includes(String(cmd[0]).toUpperCase())) throw new Error("liveRead is read-only");
  if (!dbConfigured) return (cmd[0] === "HLEN" ? 0 : null) as T;
  return send<T>(cmd);
}

async function remote<T>(cmd: Cmd): Promise<T> {
  return send<T>(scoped(cmd));
}

async function send<T>(cmd: Cmd): Promise<T> {
  const res = await fetch(url!, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok || data.error) throw new Error(`Database error: ${data.error ?? res.status}`);
  return data.result as T;
}

async function remotePipeline(cmds: Cmd[]): Promise<unknown[]> {
  if (!cmds.length) return [];
  const res = await fetch(`${url!.replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds.map(scoped)),
    cache: "no-store",
  });
  const data = (await res.json()) as { result?: unknown; error?: string }[];
  if (!res.ok) throw new Error(`Database error: ${res.status}`);
  const failed = data.find((d) => d.error);
  if (failed) throw new Error(`Database error: ${failed.error}`);
  return data.map((d) => d.result);
}

// ── In-memory fallback (same semantics, subset of commands) ──
type Mem = { strings: Map<string, string>; hashes: Map<string, Map<string, string>>; zsets: Map<string, Map<string, number>>; sets?: Map<string, Set<string>> };
const g = globalThis as unknown as { __mem?: Mem };
const mem: Mem = (g.__mem ??= { strings: new Map(), hashes: new Map(), zsets: new Map() });

function local(cmd: Cmd): unknown {
  const [op, key, ...a] = cmd.map(String);
  const h = () => mem.hashes.get(key) ?? (mem.hashes.set(key, new Map()), mem.hashes.get(key)!);
  const z = () => mem.zsets.get(key) ?? (mem.zsets.set(key, new Map()), mem.zsets.get(key)!);
  switch (op.toUpperCase()) {
    case "GET": return mem.strings.get(key) ?? null;
    case "SET":
      if (a.includes("NX") && mem.strings.has(key)) return null;
      mem.strings.set(key, a[0]); return "OK";
    case "INCR": { const n = Number(mem.strings.get(key) ?? 0) + 1; mem.strings.set(key, String(n)); return n; }
    case "DEL": return [mem.strings.delete(key), mem.hashes.delete(key), mem.zsets.delete(key)].some(Boolean) ? 1 : 0;
    case "HSET": for (let i = 0; i < a.length; i += 2) h().set(a[i], a[i + 1]); return a.length / 2;
    case "HGET": return mem.hashes.get(key)?.get(a[0]) ?? null;
    case "HDEL": return a.filter((f) => mem.hashes.get(key)?.delete(f)).length;
    case "HSCAN": {
      // Simple cursor = offset; COUNT is honoured exactly.
      const h = mem.hashes.get(key) ?? new Map();
      const start = Number(a[0]);
      const ci = a.findIndex((x) => String(x).toUpperCase() === "COUNT");
      const count = ci >= 0 ? Number(a[ci + 1]) : 10;
      const entries = [...h.entries()].slice(start, start + count);
      const next = start + count >= h.size ? "0" : String(start + count);
      return [next, entries.flat()];
    }
    case "HVALS": return [...(mem.hashes.get(key)?.values() ?? [])];
    case "HLEN": return mem.hashes.get(key)?.size ?? 0;
    case "ZADD": z().set(a[1], Number(a[0])); return 1;
    case "ZREVRANGE": {
      const all = [...(mem.zsets.get(key)?.entries() ?? [])].sort((x, y) => y[1] - x[1]).map(([m]) => m);
      const end = Number(a[1]);
      return all.slice(Number(a[0]), end < 0 ? all.length + end + 1 : end + 1);
    }
    case "ZCARD": return mem.zsets.get(key)?.size ?? 0;
    case "ZREM": return a.filter((m) => mem.zsets.get(key)?.delete(m)).length;
    case "ZRANGEBYSCORE": {
      const lo = a[0] === "-inf" ? -Infinity : Number(a[0]), hi = a[1] === "+inf" ? Infinity : Number(a[1]);
      const li = a.findIndex((x) => x.toUpperCase() === "LIMIT");
      const all = [...(mem.zsets.get(key)?.entries() ?? [])].filter(([, s]) => s >= lo && s <= hi).sort((x, y) => x[1] - y[1]).map(([m]) => m);
      return li >= 0 ? all.slice(Number(a[li + 1]), Number(a[li + 1]) + Number(a[li + 2])) : all;
    }
    case "INCRBY": { const n = Number(mem.strings.get(key) ?? 0) + Number(a[0]); mem.strings.set(key, String(n)); return n; }
    case "ZREMRANGEBYRANK": {
      const zs = mem.zsets.get(key); if (!zs) return 0;
      const all = [...zs.entries()].sort((x, y) => x[1] - y[1]).map(([m]) => m);
      const st = Number(a[0]), en = Number(a[1]);
      const del = all.slice(st < 0 ? Math.max(0, all.length + st) : st, en < 0 ? all.length + en + 1 : en + 1);
      del.forEach((m) => zs.delete(m)); return del.length;
    }
    case "HGETALL": return [...(mem.hashes.get(key)?.entries() ?? [])].flat();
    case "HSETNX": if (h().has(a[0])) return 0; h().set(a[0], a[1]); return 1;
    case "HMGET": return a.map((f) => mem.hashes.get(key)?.get(f) ?? null);
    case "SADD": { const st = (mem.sets ??= new Map()).get(key) ?? new Set<string>(); mem.sets.set(key, st); const n = a.filter((m) => !st.has(m)).length; a.forEach((m) => st.add(m)); return n; }
    case "SMEMBERS": return [...(mem.sets?.get(key) ?? [])];
    case "HINCRBY": { const n = Number(h().get(a[0]) ?? 0) + Number(a[1]); h().set(a[0], String(n)); return n; }
    default: throw new Error(`Unsupported in memory store: ${op}`);
  }
}

// ── Short cache for the shop's configuration ──
// Every page reads the same small admin documents (settings, homepage, promotions, taxonomy…). The database is
// a network trip away, so these are kept per server instance for a few seconds, and a page can load them all in
// one trip (db.prefetch). A write on this instance updates the cache at once; other instances see it within CFG_TTL.
const CFG_TTL = 20_000;
export const CONFIG_KEYS = [
  "settings", "landing", "promotions", "search", "videos", "routine", "layout", "growth", "marketing", "visibility",
  "labels", "services", "collections", "sourcing", "xmas", "theme", "taxonomy", "extras:config", "margins", "rv:ver",
];
const CFG = new Set(CONFIG_KEYS);
const gc = globalThis as unknown as { __cfg?: Map<string, { at: number; v: string | null }> };
const cfg = (gc.__cfg ??= new Map());
// Promotions also count coupon uses at checkout: kept only briefly.
const ttlOf = (k: string) => (k === "promotions" ? 5_000 : CFG_TTL);
const fresh = (k: string) => { const h = cfg.get(k); return h && Date.now() - h.at < ttlOf(k) ? h : null; };

async function cmd<T>(c: Cmd): Promise<T> {
  const op = String(c[0]).toUpperCase(), key = String(c[1] ?? "");
  if (op === "GET" && CFG.has(key)) {
    const h = fresh(key);
    if (h) return h.v as T;
    const v = dbConfigured ? await remote<string | null>(c) : (local(c) as string | null);
    cfg.set(key, { at: Date.now(), v });
    return v as T;
  }
  const out = dbConfigured ? await remote<T>(c) : (local(c) as T);
  if (CFG.has(key)) {
    if (op === "SET" && c.length === 3) cfg.set(key, { at: Date.now(), v: String(c[2]) });
    else cfg.delete(key); // any other write (SET with options, DEL, INCR…): read it fresh next time
  }
  return out;
}

/** Loads the configuration documents that aren't cached yet, in one trip. */
async function prefetch(keys: string[] = CONFIG_KEYS) {
  const want = keys.filter((k) => CFG.has(k) && !fresh(k));
  if (!want.length) return;
  try {
    const vals = dbConfigured ? await remote<(string | null)[]>(["MGET", ...want]) : want.map((k) => local(["GET", k]) as string | null);
    const at = Date.now();
    want.forEach((k, i) => cfg.set(k, { at, v: vals?.[i] ?? null }));
  } catch {
    // reads fall back to one trip each
  }
}

export const db = {
  cmd: <T = unknown>(c: Cmd): Promise<T> => cmd<T>(c),
  pipeline: (cmds: Cmd[]): Promise<unknown[]> => (dbConfigured ? remotePipeline(cmds) : Promise.resolve(cmds.map(local))),
  prefetch,
};
