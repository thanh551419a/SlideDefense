import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compilePptxBuffer } from "../lib/pptx-core.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PPTX_PATH = path.join(ROOT, "slides.pptx");
const PUBLIC_DIR = path.join(ROOT, "public");
const MEDIA_OUT_DIR = path.join(PUBLIC_DIR, "pptx_media");
const DECK_OUT_PATH = path.join(PUBLIC_DIR, "deck.json");

async function main() {
  if (!fs.existsSync(PPTX_PATH)) {
    throw new Error(`Missing master PowerPoint file at ${PPTX_PATH}`);
  }
  fs.mkdirSync(MEDIA_OUT_DIR, { recursive: true });
  for (const old of fs.readdirSync(MEDIA_OUT_DIR)) {
    fs.rmSync(path.join(MEDIA_OUT_DIR, old), { force: true });
  }

  const pptxBuf = fs.readFileSync(PPTX_PATH);
  const deck = await compilePptxBuffer(
    pptxBuf,
    async (zipPath, buf, ext, imgHash) => {
      const outName = `${path.posix.basename(zipPath, ext)}_${imgHash}${ext}`;
      fs.writeFileSync(path.join(MEDIA_OUT_DIR, outName), buf);
      return `/pptx_media/${outName}`;
    },
    { pptxFileName: "slides.pptx", source: "build" }
  );

  fs.writeFileSync(DECK_OUT_PATH, JSON.stringify(deck));
  console.log(
    `[compile-pptx] Compiled ${deck.totalSlides} slides (${deck.mainSlidesCount} main + ${
      deck.totalSlides - deck.mainSlidesCount
    } appendix), ${deck.mediaCount} media assets -> public/deck.json (hash=${deck.deckHash})`
  );
}

main().catch((err) => {
  console.error("[compile-pptx] FAILED:", err);
  process.exit(1);
});
