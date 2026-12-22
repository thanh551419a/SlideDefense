import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { put, get } from "@vercel/blob";
import { compilePptxBuffer } from "../lib/pptx-core.mjs";

const require = createRequire(import.meta.url);
let STATIC_MEDIA_SET = new Set();
try {
  const list = require("../lib/static-media-manifest.json");
  if (Array.isArray(list)) STATIC_MEDIA_SET = new Set(list);
} catch {
  // empty fallback
}

// Fast (<1.5s) Live GitHub PPTX Sync:
// 1. Queries Git Smart HTTP `info/refs?service=git-upload-pack` (3s cache, zero rate limit, zero CDN lag).
// 2. Downloads `raw.githubusercontent.com/<owner>/<repo>/<commitSha>/slides.pptx`.
// 3. Reuses all unchanged static `/pptx_media/*` & previously uploaded Blob images (0 duplicate uploads!),
//    uploading ONLY genuinely new images in parallel via `Promise.all`.

const GITHUB_OWNER = process.env.PPTX_GITHUB_OWNER || "thanh551419a";
const GITHUB_REPO = process.env.PPTX_GITHUB_REPO || "SlideDefense";
const GITHUB_PPTX_PATH = process.env.PPTX_GITHUB_PATH || "slides.pptx";
const TARGET_BRANCH = process.env.PPTX_GITHUB_BRANCH || "main";

let lastRefCheckAt = 0;
let cachedHead = null; // { branch, sha }
const memDeckBySha = new Map();
const memHashBySha = new Map();
const inFlightBySha = new Map();
let knownBlobMediaSet = null;

function hasPrivateBlob() {
  return !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

async function loadKnownBlobMediaSet() {
  if (knownBlobMediaSet) return knownBlobMediaSet;
  knownBlobMediaSet = new Set();
  if (!hasPrivateBlob()) return knownBlobMediaSet;
  try {
    const res = await get("pptx_git_cache/known_media.json", {
      access: "private",
      useCache: false
    });
    if (res && res.statusCode === 200 && res.stream) {
      const arr = JSON.parse(await new Response(res.stream).text());
      if (Array.isArray(arr)) {
        for (const k of arr) knownBlobMediaSet.add(k);
      }
    }
  } catch {
    // first run
  }
  return knownBlobMediaSet;
}

async function resolveBranchCommitSha(force = false) {
  const now = Date.now();
  if (!force && cachedHead && now - lastRefCheckAt < 3000) {
    return cachedHead;
  }
  lastRefCheckAt = now;

  const refsUrl = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}.git/info/refs?service=git-upload-pack`;
  const res = await fetch(refsUrl, {
    headers: { "User-Agent": "git/2.45.0" },
    cache: "no-store"
  });
  if (!res.ok) return cachedHead;
  const text = await res.text();

  const escapedBranch = TARGET_BRANCH.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`([0-9a-f]{40})\\s+refs\\/heads\\/${escapedBranch}(?:\\s|\\0|$)`, "m");
  const m = text.match(re);
  if (m) {
    cachedHead = { branch: TARGET_BRANCH, sha: m[1] };
    return cachedHead;
  }
  const mMain = text.match(/([0-9a-f]{40})\s+refs\/heads\/main(?:\s|\0|$)/m);
  if (mMain) {
    cachedHead = { branch: "main", sha: mMain[1] };
  }
  return cachedHead;
}

async function readBlobDeckBySha(sha) {
  if (!hasPrivateBlob()) return null;
  try {
    const res = await get(`pptx_git_cache/deck_${sha}.json`, {
      access: "private",
      useCache: false
    });
    if (res && res.statusCode === 200 && res.stream) {
      return JSON.parse(await new Response(res.stream).text());
    }
  } catch {
    // cache miss
  }
  return null;
}

async function getOrCompileSha(head) {
  if (memDeckBySha.has(head.sha)) return memDeckBySha.get(head.sha);
  if (inFlightBySha.has(head.sha)) return await inFlightBySha.get(head.sha);

  const job = (async () => {
    const fromBlob = await readBlobDeckBySha(head.sha);
    if (fromBlob) {
      memDeckBySha.set(head.sha, fromBlob);
      memHashBySha.set(head.sha, fromBlob.deckHash);
      return fromBlob;
    }

    const encodedPath = GITHUB_PPTX_PATH.split("/").map(encodeURIComponent).join("/");
    const rawUrl = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${head.sha}/${encodedPath}`;
    const rawRes = await fetch(rawUrl, { cache: "no-store" });
    if (!rawRes.ok) return null;
    const pptxBuf = Buffer.from(await rawRes.arrayBuffer());

    const blobKnown = await loadKnownBlobMediaSet();
    const pendingUploads = [];
    let addedNewMedia = false;

    const compiled = await compilePptxBuffer(
      pptxBuf,
      async (zipPath, buf, ext, imgHash) => {
        const mediaKey = `${path.posix.basename(zipPath, ext)}_${imgHash}${ext}`;
        // 1. Zero-upload fast path: image already deployed in static /pptx_media/
        if (STATIC_MEDIA_SET.has(mediaKey)) {
          return `/pptx_media/${mediaKey}`;
        }
        // 2. Zero-upload fast path: image already uploaded to Blob in an earlier push
        if (blobKnown.has(mediaKey)) {
          return `/api/pptx-media?key=${encodeURIComponent(mediaKey)}`;
        }
        // 3. Brand-new image added to PowerPoint -> upload in parallel batch
        if (hasPrivateBlob()) {
          const contentType =
            ext === ".jpg" || ext === ".jpeg"
              ? "image/jpeg"
              : ext === ".svg"
              ? "image/svg+xml"
              : "image/png";
          blobKnown.add(mediaKey);
          addedNewMedia = true;
          pendingUploads.push(
            put(`pptx_git_media/${mediaKey}`, buf, {
              access: "private",
              addRandomSuffix: false,
              allowOverwrite: true,
              contentType
            })
          );
        }
        return `/api/pptx-media?key=${encodeURIComponent(mediaKey)}`;
      },
      {
        pptxFileName: "slides.pptx",
        source: `github:${head.branch}@${head.sha.slice(0, 7)}`,
        gitCommitSha: head.sha
      }
    );

    if (pendingUploads.length > 0) {
      await Promise.all(pendingUploads);
    }

    memDeckBySha.set(head.sha, compiled);
    memHashBySha.set(head.sha, compiled.deckHash);

    if (hasPrivateBlob()) {
      const writes = [
        put(`pptx_git_cache/deck_${head.sha}.json`, JSON.stringify(compiled), {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: true,
          contentType: "application/json"
        })
      ];
      if (addedNewMedia) {
        writes.push(
          put("pptx_git_cache/known_media.json", JSON.stringify([...blobKnown]), {
            access: "private",
            addRandomSuffix: false,
            allowOverwrite: true,
            contentType: "application/json"
          })
        );
      }
      await Promise.all(writes);
    }

    return compiled;
  })();

  inFlightBySha.set(head.sha, job);
  try {
    return await job;
  } finally {
    inFlightBySha.delete(head.sha);
  }
}

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const currentHash = url.searchParams.get("currentHash") || "";
    const force = url.searchParams.get("force") === "1";

    const head = await resolveBranchCommitSha(force);
    if (!head) {
      return Response.json(
        { ok: true, source: "build-static", hasNewerDeck: false },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (currentHash && memHashBySha.get(head.sha) === currentHash) {
      return Response.json(
        {
          ok: true,
          source: `github:${head.branch}@${head.sha.slice(0, 7)}`,
          deckHash: currentHash,
          gitCommitSha: head.sha,
          hasNewerDeck: false
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const compiled = await getOrCompileSha(head);
    if (!compiled) {
      return Response.json(
        { ok: true, source: "build-static", hasNewerDeck: false },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (currentHash && compiled.deckHash === currentHash) {
      return Response.json(
        {
          ok: true,
          source: compiled.source,
          deckHash: compiled.deckHash,
          gitCommitSha: head.sha,
          hasNewerDeck: false
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return Response.json(
      {
        ok: true,
        source: compiled.source,
        deckHash: compiled.deckHash,
        gitCommitSha: head.sha,
        hasNewerDeck: true,
        deck: compiled
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/deck] error:", err);
    return Response.json({ ok: false, error: String(err?.message || err) }, { status: 500 });
  }
}
