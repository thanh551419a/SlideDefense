import fs from "node:fs";
import path from "node:path";
import { Redis } from "@upstash/redis";
import { put, get } from "@vercel/blob";

let redisClient = null;
function getRedis() {
  if (redisClient) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
  if (url && token) {
    redisClient = new Redis({ url, token });
    return redisClient;
  }
  return null;
}

function hasPrivateBlob() {
  return !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

const LOCAL_STORE_PATH = path.resolve(process.cwd(), ".local-sync-store.json");

// Fluid Compute warm instance cache with short read-through TTL (1.1s) so idle polling consumes near-zero Blob ops
// while multi-instance writes still propagate within ~1.1s.
const warmCache = new Map(); // key -> { val, readAt }

function sanitizeRoom(raw) {
  const cleaned = String(raw || "default")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 32);
  return cleaned || "default";
}

function blobPathForKey(key) {
  return `rehearsal_state/${key.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
}

async function readStoreKey(key, defaultVal, bypassWarmTtl = false) {
  const now = Date.now();
  const cached = warmCache.get(key);
  if (!bypassWarmTtl && cached && now - cached.readAt < 1100) {
    return cached.val;
  }

  const redis = getRedis();
  if (redis) {
    const val = (await redis.get(key)) ?? defaultVal;
    warmCache.set(key, { val, readAt: now });
    return val;
  }

  if (hasPrivateBlob()) {
    try {
      const res = await get(blobPathForKey(key), { access: "private", useCache: false });
      if (res && res.statusCode === 200 && res.stream) {
        const txt = await new Response(res.stream).text();
        const parsed = JSON.parse(txt);
        warmCache.set(key, { val: parsed, readAt: now });
        return parsed;
      }
    } catch (err) {
      // Not found yet on first run -> return defaultVal
      const msg = String(err?.message || "");
      if (!msg.toLowerCase().includes("not found") && !msg.includes("404")) {
        console.error("[sync] blob get warning:", msg);
      }
    }
    warmCache.set(key, { val: defaultVal, readAt: now });
    return defaultVal;
  }

  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, "utf8"));
      if (parsed[key] !== undefined) {
        warmCache.set(key, { val: parsed[key], readAt: now });
        return parsed[key];
      }
    }
  } catch {
    // ignore
  }
  return cached?.val ?? defaultVal;
}

async function writeStoreKey(key, value, ttlSec = null) {
  warmCache.set(key, { val: value, readAt: Date.now() });

  const redis = getRedis();
  if (redis) {
    if (ttlSec) await redis.set(key, value, { ex: ttlSec });
    else await redis.set(key, value);
    return "upstash-redis";
  }

  if (hasPrivateBlob()) {
    await put(blobPathForKey(key), JSON.stringify(value), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json"
    });
    return "vercel-blob";
  }

  try {
    let cur = {};
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      cur = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, "utf8"));
    }
    cur[key] = value;
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(cur, null, 2));
  } catch {
    // ignore
  }
  return "memory";
}

// Keep presence lightweight in Fluid Compute warm memory (flushed at most every 15s to Blob)
const presenceByRoom = new Map();
let lastPresenceFlushMs = 0;

function updatePresenceMemory(room, clientId, name, coMode, nowMs) {
  let mapObj = presenceByRoom.get(room) || {};
  const pruned = {};
  for (const [cid, info] of Object.entries(mapObj)) {
    if (info && nowMs - (info.seenAt || 0) < 16000) pruned[cid] = info;
  }
  if (clientId) {
    pruned[clientId] = { name, coMode: !!coMode, seenAt: nowMs };
  }
  presenceByRoom.set(room, pruned);
  return pruned;
}

const DEFAULT_SCRIPTS_STATE = () => ({
  version: 1,
  updatedAt: 0,
  lastEditor: "",
  lastEditedKey: "",
  items: {}
});

const DEFAULT_LIVE_STATE = () => ({
  version: 1,
  slideKey: "sld_256",
  slideIdx: 0,
  deckFilter: "main",
  running: false,
  runStartedAtServerMs: 0,
  baseActualMs: {},
  actorId: "",
  actorName: "",
  lastAction: "Khởi tạo phòng",
  updatedAt: 0
});

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const room = sanitizeRoom(url.searchParams.get("room"));
    const clientSv = parseInt(url.searchParams.get("sv") || "0", 10);
    const clientLv = parseInt(url.searchParams.get("lv") || "0", 10);
    const clientId = String(url.searchParams.get("clientId") || "").slice(0, 40);
    const clientName = String(url.searchParams.get("name") || "Người xem").slice(0, 32);
    const coMode = url.searchParams.get("coMode") === "1";
    const nowMs = Date.now();

    const scriptsKey = "rehearsal:scripts:v1";
    const liveKey = `rehearsal:live:${room}`;
    const presKey = `rehearsal:presence:${room}`;

    if (!presenceByRoom.has(room)) {
      const storedPres = await readStoreKey(presKey, {});
      presenceByRoom.set(room, storedPres);
    }

    const [scripts, live] = await Promise.all([
      readStoreKey(scriptsKey, DEFAULT_SCRIPTS_STATE()),
      readStoreKey(liveKey, DEFAULT_LIVE_STATE())
    ]);

    const presence = updatePresenceMemory(room, clientId, clientName, coMode, nowMs);
    if (nowMs - lastPresenceFlushMs > 15000) {
      lastPresenceFlushMs = nowMs;
      writeStoreKey(presKey, presence, 60).catch(() => {});
    }

    const viewers = Object.entries(presence).map(([id, p]) => ({
      id,
      name: p.name,
      coMode: !!p.coMode
    }));

    const storageBackend = getRedis()
      ? "upstash-redis"
      : hasPrivateBlob()
      ? "vercel-blob"
      : "memory";

    return Response.json(
      {
        ok: true,
        serverNowMs: nowMs,
        storageBackend,
        room,
        scriptsVersion: scripts.version,
        scripts: scripts.version !== clientSv ? scripts : null,
        liveVersion: live.version,
        live: live.version !== clientLv ? live : null,
        viewers
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (err) {
    console.error("[GET /api/sync] error:", err);
    return Response.json({ ok: false, error: String(err?.message || err) }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const action = String(body.action || "");
    const room = sanitizeRoom(body.room);
    const clientId = String(body.clientId || "").slice(0, 40);
    const actorName = String(body.actorName || "Thành viên").slice(0, 32);
    const nowMs = Date.now();

    const scriptsKey = "rehearsal:scripts:v1";
    const liveKey = `rehearsal:live:${room}`;

    if (action === "save_script") {
      const slideKey = String(body.slideKey || "").slice(0, 40);
      if (!slideKey) {
        return Response.json({ ok: false, error: "Missing slideKey" }, { status: 400 });
      }
      const cur = await readStoreKey(scriptsKey, DEFAULT_SCRIPTS_STATE(), true);
      const prevItem = cur.items?.[slideKey] || {};
      const nextItem = {
        ...prevItem,
        updatedAt: nowMs,
        updatedBy: actorName
      };
      if (typeof body.speech === "string") nextItem.speech = body.speech.slice(0, 12000);
      if (typeof body.hook === "string") nextItem.hook = body.hook.slice(0, 600);
      if (typeof body.breath === "string") nextItem.breath = body.breath.slice(0, 600);
      if (typeof body.titleOverride === "string") nextItem.titleOverride = body.titleOverride.slice(0, 240);
      if (typeof body.dur === "number" && Number.isFinite(body.dur)) {
        nextItem.dur = Math.max(3, Math.min(600, Math.round(body.dur)));
      }

      const nextScripts = {
        version: (cur.version || 1) + 1,
        updatedAt: nowMs,
        lastEditor: actorName,
        lastEditedKey: slideKey,
        items: {
          ...(cur.items || {}),
          [slideKey]: nextItem
        }
      };
      const storageBackend = await writeStoreKey(scriptsKey, nextScripts);
      return Response.json({
        ok: true,
        serverNowMs: nowMs,
        storageBackend,
        scriptsVersion: nextScripts.version,
        scripts: nextScripts
      });
    }

    if (action === "reset_script") {
      const slideKey = String(body.slideKey || "").slice(0, 40);
      const cur = await readStoreKey(scriptsKey, DEFAULT_SCRIPTS_STATE(), true);
      const nextItems = { ...(cur.items || {}) };
      if (slideKey === "__ALL__") {
        for (const k of Object.keys(nextItems)) delete nextItems[k];
      } else {
        delete nextItems[slideKey];
      }
      const nextScripts = {
        version: (cur.version || 1) + 1,
        updatedAt: nowMs,
        lastEditor: actorName,
        lastEditedKey: slideKey,
        items: nextItems
      };
      const storageBackend = await writeStoreKey(scriptsKey, nextScripts);
      return Response.json({
        ok: true,
        serverNowMs: nowMs,
        storageBackend,
        scriptsVersion: nextScripts.version,
        scripts: nextScripts
      });
    }

    if (action === "update_live") {
      const cur = await readStoreKey(liveKey, DEFAULT_LIVE_STATE(), true);
      const baseActualMs = { ...(cur.baseActualMs || {}) };

      if (cur.running && cur.runStartedAtServerMs > 0 && cur.slideKey) {
        const delta = Math.max(0, nowMs - cur.runStartedAtServerMs);
        baseActualMs[cur.slideKey] = Math.round((baseActualMs[cur.slideKey] || 0) + delta);
      }

      let nextSlideKey = typeof body.slideKey === "string" ? body.slideKey : cur.slideKey;
      let nextSlideIdx = typeof body.slideIdx === "number" ? body.slideIdx : cur.slideIdx;
      let nextDeckFilter =
        body.deckFilter === "all" || body.deckFilter === "main"
          ? body.deckFilter
          : cur.deckFilter || "main";
      let nextRunning = typeof body.running === "boolean" ? body.running : cur.running;
      const lastAction = String(body.label || "Cập nhật trạng thái");

      if (body.op === "reset_slide" && nextSlideKey) {
        baseActualMs[nextSlideKey] = 0;
      } else if (body.op === "reset_all") {
        for (const k of Object.keys(baseActualMs)) delete baseActualMs[k];
        nextRunning = false;
        nextSlideIdx = 0;
        if (typeof body.firstSlideKey === "string") nextSlideKey = body.firstSlideKey;
      }

      const nextLive = {
        version: (cur.version || 1) + 1,
        slideKey: nextSlideKey,
        slideIdx: nextSlideIdx,
        deckFilter: nextDeckFilter,
        running: nextRunning,
        runStartedAtServerMs: nextRunning ? nowMs : 0,
        baseActualMs,
        actorId: clientId,
        actorName,
        lastAction,
        updatedAt: nowMs
      };

      const storageBackend = await writeStoreKey(liveKey, nextLive, 86400 * 7);
      return Response.json({
        ok: true,
        serverNowMs: nowMs,
        storageBackend,
        liveVersion: nextLive.version,
        live: nextLive
      });
    }

    return Response.json({ ok: false, error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err) {
    console.error("[POST /api/sync] error:", err);
    return Response.json({ ok: false, error: String(err?.message || err) }, { status: 500 });
  }
}
