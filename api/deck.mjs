import path from "node:path";
import { put, get } from "@vercel/blob";
import { compilePptxBuffer } from "../lib/pptx-core.mjs";

// Zero-Rate-Limit, Zero-CDN-Lag GitHub PPTX Sync:
// 1. Queries Git Smart HTTP `info/refs?service=git-upload-pack` (no 60/hr API rate limit, 0s cache delay!)
//    to read the exact latest commit SHA of `workspace-root` (or `main`).
// 2. Downloads `raw.githubusercontent.com/<owner>/<repo>/<commitSha>/<path>` (fetching by immutable SHA
//    bypasses Fastly's 300s branch cache so `git push` by any collaborator updates the web immediately!).
// 3. Compiles all slides + caches JSON & extracted media in Vercel Blob (`spike-rehearsal-store`).

const GITHUB_OWNER = process.env.PPTX_GITHUB_OWNER || "thanh551419a";
const GITHUB_REPO = process.env.PPTX_GITHUB_REPO || "SlideDefense";
const GITHUB_PPTX_PATH = process.env.PPTX_GITHUB_PATH || "slides.pptx";
const TARGET_BRANCH = process.env.PPTX_GITHUB_BRANCH || "main";

let lastRefCheckAt = 0;
let cachedHead = null; // { branch, sha }
const memDeckBySha = new Map();
const memHashBySha = new Map();

function hasPrivateBlob() {
  return !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

async function resolveBranchCommitSha(force = false) {
  const now = Date.now();
  if (!force && cachedHead && now - lastRefCheckAt < 12000) {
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

  // Match `40-hex-sha refs/heads/<branch>`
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

    // Fast path if we already mapped this commit SHA's deckHash in memory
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

    let compiled = memDeckBySha.get(head.sha) || (await readBlobDeckBySha(head.sha));

    if (!compiled) {
      const encodedPath = GITHUB_PPTX_PATH.split("/").map(encodeURIComponent).join("/");
      const rawUrl = `https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/${head.sha}/${encodedPath}`;
      const rawRes = await fetch(rawUrl, { cache: "no-store" });
      if (!rawRes.ok) {
        return Response.json(
          { ok: true, source: "build-static", hasNewerDeck: false },
          { headers: { "Cache-Control": "no-store" } }
        );
      }
      const pptxBuf = Buffer.from(await rawRes.arrayBuffer());

      // Check SHA-1 hash of downloaded pptx first before uploading media if identical to client's hash
      const crypto = await import("node:crypto");
      const quickHash = crypto.createHash("sha1").update(pptxBuf).digest("hex").slice(0, 12);
      if (currentHash && quickHash === currentHash) {
        memHashBySha.set(head.sha, quickHash);
        return Response.json(
          {
            ok: true,
            source: `github:${head.branch}@${head.sha.slice(0, 7)}`,
            deckHash: quickHash,
            gitCommitSha: head.sha,
            hasNewerDeck: false
          },
          { headers: { "Cache-Control": "no-store" } }
        );
      }

      compiled = await compilePptxBuffer(
        pptxBuf,
        async (zipPath, buf, ext, imgHash) => {
          const mediaKey = `${path.posix.basename(zipPath, ext)}_${imgHash}${ext}`;
          if (hasPrivateBlob()) {
            const contentType =
              ext === ".jpg" || ext === ".jpeg"
                ? "image/jpeg"
                : ext === ".svg"
                ? "image/svg+xml"
                : "image/png";
            await put(`pptx_git_media/${mediaKey}`, buf, {
              access: "private",
              addRandomSuffix: false,
              allowOverwrite: true,
              contentType
            });
          }
          return `/api/pptx-media?key=${encodeURIComponent(mediaKey)}`;
        },
        {
          pptxFileName: "slides.pptx",
          source: `github:${head.branch}@${head.sha.slice(0, 7)}`,
          gitCommitSha: head.sha
        }
      );

      memDeckBySha.set(head.sha, compiled);
      memHashBySha.set(head.sha, compiled.deckHash);
      if (hasPrivateBlob()) {
        await put(`pptx_git_cache/deck_${head.sha}.json`, JSON.stringify(compiled), {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: true,
          contentType: "application/json"
        });
      }
    } else {
      memDeckBySha.set(head.sha, compiled);
      memHashBySha.set(head.sha, compiled.deckHash);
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
