import { get } from "@vercel/blob";

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const key = String(url.searchParams.get("key") || "").replace(/[^a-zA-Z0-9._-]/g, "");
    if (!key) return new Response("Missing key", { status: 400 });

    const res = await get(`pptx_git_media/${key}`, { access: "private" });
    if (!res || res.statusCode !== 200 || !res.stream) {
      return new Response("Not found", { status: 404 });
    }

    return new Response(res.stream, {
      status: 200,
      headers: {
        "Content-Type": res.blob?.contentType || "image/png",
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable"
      }
    });
  } catch (err) {
    console.error("[GET /api/pptx-media] error:", err);
    return new Response("Not found", { status: 404 });
  }
}
