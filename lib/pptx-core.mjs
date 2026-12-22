import path from "node:path";
import crypto from "node:crypto";
import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { SEED_BY_SLD_ID } from "../scripts/seed-scripts.mjs";

const EMU_PER_PX = 9525; // 96 DPI: 12192000 EMU -> 1280px, 6858000 EMU -> 720px

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  preserveOrder: true,
  trimValues: false
});

const xmlSimple = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  trimValues: false
});

function parseXmlOrdered(xmlStr) {
  return xmlParser.parse(xmlStr);
}

function localTag(tag) {
  const idx = tag.indexOf(":");
  return idx >= 0 ? tag.slice(idx + 1) : tag;
}

function attrsOf(node) {
  return node?.[":@"] || {};
}

function childrenOf(node, tagName = null) {
  if (!node || typeof node !== "object") return [];
  for (const k of Object.keys(node)) {
    if (k === ":@") continue;
    const arr = Array.isArray(node[k]) ? node[k] : [];
    if (!tagName) return arr;
    return arr.filter((ch) => {
      const ck = Object.keys(ch).find((x) => x !== ":@");
      return ck && localTag(ck) === tagName;
    });
  }
  return [];
}

function firstChild(node, tagName) {
  const arr = childrenOf(node, tagName);
  return arr.length ? arr[0] : null;
}

function nodeTag(node) {
  if (!node || typeof node !== "object") return "";
  const k = Object.keys(node).find((x) => x !== ":@");
  return k ? localTag(k) : "";
}

function hexToRgb(hex) {
  const clean = (hex || "000000").replace("#", "").padStart(6, "0");
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

function rgbToHex({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h, s, l };
}

function hslToRgb(h, s, l) {
  if (s === 0) {
    const v = l * 255;
    return { r: v, g: v, b: v };
  }
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: hue2rgb(p, q, h + 1 / 3) * 255,
    g: hue2rgb(p, q, h) * 255,
    b: hue2rgb(p, q, h - 1 / 3) * 255
  };
}

function applyColorModifiers(hex, clrNode) {
  let { r, g, b } = hexToRgb(hex);
  let alpha = 1;
  let { h, s, l } = rgbToHsl(r, g, b);
  let hslChanged = false;

  for (const mod of childrenOf(clrNode)) {
    const t = nodeTag(mod);
    const val = parseInt(attrsOf(mod)["@_val"] || "0", 10);
    if (t === "alpha") alpha = Math.max(0, Math.min(1, val / 100000));
    else if (t === "lumMod") { l *= val / 100000; hslChanged = true; }
    else if (t === "lumOff") { l += val / 100000; hslChanged = true; }
    else if (t === "tint") {
      const f = val / 100000;
      r = r * f + 255 * (1 - f);
      g = g * f + 255 * (1 - f);
      b = b * f + 255 * (1 - f);
    } else if (t === "shade") {
      const f = val / 100000;
      r *= f; g *= f; b *= f;
    }
  }
  if (hslChanged) {
    l = Math.max(0, Math.min(1, l));
    ({ r, g, b } = hslToRgb(h, s, l));
  }
  if (alpha < 0.999) {
    return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Number(alpha.toFixed(3))})`;
  }
  return rgbToHex({ r, g, b });
}

function resolveColorFromContainer(containerNode, themeColors, phClr = null) {
  if (!containerNode) return null;
  for (const ch of childrenOf(containerNode)) {
    const t = nodeTag(ch);
    if (t === "srgbClr") return applyColorModifiers("#" + (attrsOf(ch)["@_val"] || "000000"), ch);
    if (t === "sysClr") return applyColorModifiers("#" + (attrsOf(ch)["@_lastClr"] || "000000"), ch);
    if (t === "schemeClr") {
      const key = attrsOf(ch)["@_val"];
      const mapAlias = { tx1: "dk1", tx2: "dk2", bg1: "lt1", bg2: "lt2" };
      const base = key === "phClr" && phClr ? phClr : themeColors[key] || themeColors[mapAlias[key]] || "#000000";
      return applyColorModifiers(base, ch);
    }
    if (t === "prstClr") return attrsOf(ch)["@_val"] || "#000000";
  }
  return null;
}

function resolveFill(propNode, styleNode, themeColors) {
  if (propNode) {
    if (firstChild(propNode, "noFill")) return "transparent";
    const sf = firstChild(propNode, "solidFill");
    if (sf) return resolveColorFromContainer(sf, themeColors) || "transparent";
    const gf = firstChild(propNode, "gradFill");
    if (gf) {
      const gsLst = firstChild(gf, "gsLst");
      const stops = childrenOf(gsLst, "gs").map((gs) => {
        const pos = Math.round(parseInt(attrsOf(gs)["@_pos"] || "0", 10) / 1000);
        const col = resolveColorFromContainer(gs, themeColors) || "#FFFFFF";
        return `${col} ${pos}%`;
      });
      if (stops.length >= 2) {
        const lin = firstChild(gf, "lin");
        const ang = lin ? Math.round(parseInt(attrsOf(lin)["@_ang"] || "0", 10) / 60000) + 90 : 180;
        return `linear-gradient(${ang}deg, ${stops.join(", ")})`;
      }
    }
  }
  if (styleNode) {
    const fillRef = firstChild(styleNode, "fillRef");
    if (fillRef && parseInt(attrsOf(fillRef)["@_idx"] || "0", 10) > 0) {
      return resolveColorFromContainer(fillRef, themeColors) || "transparent";
    }
  }
  return "transparent";
}

function resolveStroke(lnNode, styleNode, themeColors) {
  if (lnNode) {
    if (firstChild(lnNode, "noFill")) return null;
    const wAttr = attrsOf(lnNode)["@_w"];
    const wPx = wAttr !== undefined ? parseInt(wAttr, 10) / EMU_PER_PX : 1;
    if (wAttr !== undefined && parseInt(wAttr, 10) === 0) return null;
    const sf = firstChild(lnNode, "solidFill");
    let color = sf ? resolveColorFromContainer(sf, themeColors) : null;
    if (!color && styleNode) {
      const lnRef = firstChild(styleNode, "lnRef");
      if (lnRef && parseInt(attrsOf(lnRef)["@_idx"] || "0", 10) > 0) {
        color = resolveColorFromContainer(lnRef, themeColors);
      }
    }
    if (!color) return null;
    const dashNode = firstChild(lnNode, "prstDash");
    const dashVal = dashNode ? attrsOf(dashNode)["@_val"] : "solid";
    const headEnd = firstChild(lnNode, "headEnd");
    const tailEnd = firstChild(lnNode, "tailEnd");
    return {
      width: Number(Math.max(0.75, wPx).toFixed(2)),
      color,
      dash: dashVal && dashVal !== "solid" ? "dashed" : "solid",
      headArrow: headEnd && attrsOf(headEnd)["@_type"] && attrsOf(headEnd)["@_type"] !== "none",
      tailArrow: tailEnd && attrsOf(tailEnd)["@_type"] && attrsOf(tailEnd)["@_type"] !== "none"
    };
  }
  return null;
}

function extractRPrStyle(rPrNode, themeColors) {
  if (!rPrNode) return {};
  const a = attrsOf(rPrNode);
  const out = {};
  if (a["@_sz"] !== undefined) out.pt = parseInt(a["@_sz"], 10) / 100;
  if (a["@_b"] !== undefined) out.b = a["@_b"] === "1" || a["@_b"] === "true";
  if (a["@_i"] !== undefined) out.i = a["@_i"] === "1" || a["@_i"] === "true";
  if (a["@_u"] !== undefined && a["@_u"] !== "none") out.u = true;
  const sf = firstChild(rPrNode, "solidFill");
  if (sf) {
    const c = resolveColorFromContainer(sf, themeColors);
    if (c) out.color = c;
  }
  const latin = firstChild(rPrNode, "latin") || firstChild(rPrNode, "ea") || firstChild(rPrNode, "cs");
  if (latin && attrsOf(latin)["@_typeface"]) {
    const tf = attrsOf(latin)["@_typeface"];
    if (!tf.startsWith("+")) out.font = tf;
  }
  return out;
}

function extractTextFromNode(node) {
  let out = "";
  for (const ch of childrenOf(node)) {
    if ("#text" in ch) out += String(ch["#text"]);
    else out += extractTextFromNode(ch);
  }
  return out;
}

function parseTxBody(txBodyNode, styleNode, themeColors, defaultTextColor = "#111827") {
  if (!txBodyNode) return null;
  const bodyPr = firstChild(txBodyNode, "bodyPr");
  const bAttrs = attrsOf(bodyPr);
  const anchorMap = { t: "flex-start", ctr: "center", b: "flex-end" };
  const vAlign = anchorMap[bAttrs["@_anchor"]] || "flex-start";
  const wrap = bAttrs["@_wrap"] !== "none";
  const padL = bAttrs["@_lIns"] !== undefined ? parseInt(bAttrs["@_lIns"], 10) / EMU_PER_PX : 9.6;
  const padR = bAttrs["@_rIns"] !== undefined ? parseInt(bAttrs["@_rIns"], 10) / EMU_PER_PX : 9.6;
  const padT = bAttrs["@_tIns"] !== undefined ? parseInt(bAttrs["@_tIns"], 10) / EMU_PER_PX : 4.8;
  const padB = bAttrs["@_bIns"] !== undefined ? parseInt(bAttrs["@_bIns"], 10) / EMU_PER_PX : 4.8;

  let styleFontColor = null;
  if (styleNode) {
    const fontRef = firstChild(styleNode, "fontRef");
    if (fontRef) styleFontColor = resolveColorFromContainer(fontRef, themeColors);
  }

  const lstStyle = firstChild(txBodyNode, "lstStyle");
  const lstDefPPr = firstChild(lstStyle, "defPPr");
  const lstDefStyle = extractRPrStyle(firstChild(lstDefPPr, "defRPr"), themeColors);
  const lstDefAlign = attrsOf(lstDefPPr)["@_algn"];

  const lvlStyles = {};
  const lvlAligns = {};
  for (let lv = 1; lv <= 9; lv++) {
    const lp = firstChild(lstStyle, `lvl${lv}pPr`);
    if (lp) {
      lvlStyles[lv] = extractRPrStyle(firstChild(lp, "defRPr"), themeColors);
      lvlAligns[lv] = attrsOf(lp)["@_algn"];
    }
  }

  const paragraphs = [];
  const plainLines = [];

  for (const pNode of childrenOf(txBodyNode, "p")) {
    const pPr = firstChild(pNode, "pPr");
    const pAttrs = attrsOf(pPr);
    const lvl = parseInt(pAttrs["@_lvl"] || "0", 10) + 1;
    const rawAlign = pAttrs["@_algn"] || lvlAligns[lvl] || lstDefAlign || "l";
    const alignMap = { l: "left", ctr: "center", r: "right", just: "justify" };
    const align = alignMap[rawAlign] || "left";
    const pDefStyle = extractRPrStyle(firstChild(pPr, "defRPr"), themeColors);
    const marL = pAttrs["@_marL"] ? parseInt(pAttrs["@_marL"], 10) / EMU_PER_PX : 0;
    const indent = pAttrs["@_indent"] ? parseInt(pAttrs["@_indent"], 10) / EMU_PER_PX : 0;

    let lineHeight = 1.24;
    const lnSpc = firstChild(pPr, "lnSpc");
    if (lnSpc) {
      const spcPct = firstChild(lnSpc, "spcPct");
      if (spcPct && attrsOf(spcPct)["@_val"]) {
        lineHeight = Math.max(0.9, (parseInt(attrsOf(spcPct)["@_val"], 10) / 100000) * 1.18);
      }
    }
    let spaceBefore = 0;
    const spcBef = firstChild(pPr, "spcBef");
    if (spcBef) {
      const pts = firstChild(spcBef, "spcPts");
      if (pts && attrsOf(pts)["@_val"]) spaceBefore = (parseInt(attrsOf(pts)["@_val"], 10) / 100) * (96 / 72);
    }
    let spaceAfter = 0;
    const spcAft = firstChild(pPr, "spcAft");
    if (spcAft) {
      const pts = firstChild(spcAft, "spcPts");
      if (pts && attrsOf(pts)["@_val"]) spaceAfter = (parseInt(attrsOf(pts)["@_val"], 10) / 100) * (96 / 72);
    }

    let bullet = null;
    if (pPr && !firstChild(pPr, "buNone")) {
      const buChar = firstChild(pPr, "buChar");
      if (buChar && attrsOf(buChar)["@_char"]) bullet = attrsOf(buChar)["@_char"];
    }

    const runs = [];
    let pText = "";
    for (const ch of childrenOf(pNode)) {
      const ct = nodeTag(ch);
      if (ct === "r" || ct === "fld") {
        const rPr = firstChild(ch, "rPr");
        const tNode = firstChild(ch, "t");
        const txt = tNode ? extractTextFromNode(tNode) : "";
        if (!txt) continue;
        const rStyle = extractRPrStyle(rPr, themeColors);
        runs.push({
          pt: rStyle.pt ?? pDefStyle.pt ?? lvlStyles[lvl]?.pt ?? lstDefStyle.pt ?? 16,
          b: rStyle.b ?? pDefStyle.b ?? lvlStyles[lvl]?.b ?? lstDefStyle.b ?? false,
          i: rStyle.i ?? pDefStyle.i ?? lvlStyles[lvl]?.i ?? lstDefStyle.i ?? false,
          u: rStyle.u ?? pDefStyle.u ?? lvlStyles[lvl]?.u ?? lstDefStyle.u ?? false,
          color:
            rStyle.color ??
            pDefStyle.color ??
            lvlStyles[lvl]?.color ??
            lstDefStyle.color ??
            styleFontColor ??
            defaultTextColor,
          font: rStyle.font ?? pDefStyle.font ?? lvlStyles[lvl]?.font ?? lstDefStyle.font ?? "Segoe UI",
          text: txt
        });
        pText += txt;
      } else if (ct === "br") {
        runs.push({ br: true });
        pText += "\n";
      }
    }

    if (pText.trim()) plainLines.push(pText.trim());
    paragraphs.push({
      align,
      lineHeight: Number(lineHeight.toFixed(2)),
      spaceBefore: Number(spaceBefore.toFixed(1)),
      spaceAfter: Number(spaceAfter.toFixed(1)),
      marL: Number(marL.toFixed(1)),
      indent: Number(indent.toFixed(1)),
      bullet,
      runs
    });
  }

  return {
    vAlign,
    wrap,
    pad: [Number(padT.toFixed(1)), Number(padR.toFixed(1)), Number(padB.toFixed(1)), Number(padL.toFixed(1))],
    paragraphs,
    plainText: plainLines.join(" ").trim()
  };
}

function parseXfrm(xfrmNode, mapRect) {
  if (!xfrmNode) return null;
  const off = firstChild(xfrmNode, "off");
  const ext = firstChild(xfrmNode, "ext");
  if (!off || !ext) return null;
  const rawX = parseInt(attrsOf(off)["@_x"] || "0", 10);
  const rawY = parseInt(attrsOf(off)["@_y"] || "0", 10);
  const rawW = parseInt(attrsOf(ext)["@_cx"] || "0", 10);
  const rawH = parseInt(attrsOf(ext)["@_cy"] || "0", 10);
  const mapped = mapRect(rawX, rawY, rawW, rawH);
  const a = attrsOf(xfrmNode);
  const rot = a["@_rot"] ? parseInt(a["@_rot"], 10) / 60000 : 0;
  const flipH = a["@_flipH"] === "1" || a["@_flipH"] === "true";
  const flipV = a["@_flipV"] === "1" || a["@_flipV"] === "true";
  return {
    x: Number((mapped.x / EMU_PER_PX).toFixed(2)),
    y: Number((mapped.y / EMU_PER_PX).toFixed(2)),
    w: Number((mapped.w / EMU_PER_PX).toFixed(2)),
    h: Number((mapped.h / EMU_PER_PX).toFixed(2)),
    rot: Number(rot.toFixed(2)),
    flipH,
    flipV
  };
}

function parseSpTree(spTreeNode, ctx, mapRect = (x, y, w, h) => ({ x, y, w, h })) {
  const elements = [];
  for (const ch of childrenOf(spTreeNode)) {
    const t = nodeTag(ch);
    if (t === "sp" || t === "cxnSp") {
      const spPr = firstChild(ch, "spPr");
      const styleNode = firstChild(ch, "style");
      const box = parseXfrm(firstChild(spPr, "xfrm"), mapRect);
      if (!box) continue;
      const prstGeom = firstChild(spPr, "prstGeom");
      const prst = prstGeom ? attrsOf(prstGeom)["@_prst"] || "rect" : "rect";
      let radius = 0;
      if (prst === "roundRect") {
        let adj = 16667;
        const avLst = firstChild(prstGeom, "avLst");
        for (const gd of childrenOf(avLst, "gd")) {
          const m = (attrsOf(gd)["@_fmla"] || "").match(/val\s+(\d+)/);
          if (m) adj = parseInt(m[1], 10);
        }
        radius = Number((Math.min(box.w, box.h) * (adj / 100000)).toFixed(1));
      } else if (prst === "ellipse") {
        radius = 9999;
      }

      const fill = resolveFill(spPr, styleNode, ctx.themeColors);
      const stroke = resolveStroke(firstChild(spPr, "ln"), styleNode, ctx.themeColors);
      const txBody = parseTxBody(firstChild(ch, "txBody"), styleNode, ctx.themeColors);
      if (txBody && txBody.plainText) {
        let maxPt = 0;
        for (const p of txBody.paragraphs) {
          for (const r of p.runs) if (r.pt && r.pt > maxPt) maxPt = r.pt;
        }
        ctx.slideTexts.push({ y: box.y, x: box.x, maxPt, text: txBody.plainText });
      }

      if (t === "cxnSp" || prst === "line" || prst.startsWith("straightConnector")) {
        elements.push({ type: "line", box, stroke: stroke || { width: 1.5, color: "#475569", dash: "solid" } });
      } else {
        elements.push({
          type: "shape",
          prst,
          box,
          radius,
          fill,
          stroke,
          text: txBody && txBody.paragraphs.some((p) => p.runs.length > 0) ? txBody : null
        });
      }
    } else if (t === "pic") {
      const spPr = firstChild(ch, "spPr");
      const box = parseXfrm(firstChild(spPr, "xfrm"), mapRect);
      if (!box) continue;
      const blipFill = firstChild(ch, "blipFill");
      const blip = firstChild(blipFill, "blip");
      const rId = blip ? attrsOf(blip)["@_r:embed"] : null;
      const src = rId && ctx.mediaByRel[rId] ? ctx.mediaByRel[rId] : null;
      if (!src) continue;
      const srcRect = firstChild(blipFill, "srcRect");
      let crop = null;
      if (srcRect) {
        const sa = attrsOf(srcRect);
        const l = parseInt(sa["@_l"] || "0", 10) / 100000;
        const tC = parseInt(sa["@_t"] || "0", 10) / 100000;
        const r = parseInt(sa["@_r"] || "0", 10) / 100000;
        const b = parseInt(sa["@_b"] || "0", 10) / 100000;
        if (l || tC || r || b) crop = { l, t: tC, r, b };
      }
      const stroke = resolveStroke(firstChild(spPr, "ln"), null, ctx.themeColors);
      elements.push({ type: "pic", box, src, crop, stroke });
    } else if (t === "graphicFrame") {
      const box = parseXfrm(firstChild(ch, "xfrm"), mapRect);
      if (!box) continue;
      const tbl = firstChild(firstChild(firstChild(ch, "graphic"), "graphicData"), "tbl");
      if (!tbl) continue;
      const colsPx = childrenOf(firstChild(tbl, "tblGrid"), "gridCol").map((gc) =>
        Number((parseInt(attrsOf(gc)["@_w"] || "0", 10) / EMU_PER_PX).toFixed(2))
      );
      const rows = [];
      for (const tr of childrenOf(tbl, "tr")) {
        const hPx = Number((parseInt(attrsOf(tr)["@_h"] || "300000", 10) / EMU_PER_PX).toFixed(2));
        const cells = [];
        for (const tc of childrenOf(tr, "tc")) {
          const tcAttrs = attrsOf(tc);
          if (tcAttrs["@_hMerge"] === "1" || tcAttrs["@_vMerge"] === "1") {
            cells.push({ skip: true });
            continue;
          }
          const colSpan = parseInt(tcAttrs["@_gridSpan"] || "1", 10);
          const rowSpan = parseInt(tcAttrs["@_rowSpan"] || "1", 10);
          const tcPr = firstChild(tc, "tcPr");
          const tcPrAttrs = attrsOf(tcPr);
          const fill = resolveFill(tcPr, null, ctx.themeColors);
          const bL = resolveStroke(firstChild(tcPr, "lnL"), null, ctx.themeColors);
          const bR = resolveStroke(firstChild(tcPr, "lnR"), null, ctx.themeColors);
          const bT = resolveStroke(firstChild(tcPr, "lnT"), null, ctx.themeColors);
          const bB = resolveStroke(firstChild(tcPr, "lnB"), null, ctx.themeColors);
          const padL = tcPrAttrs["@_marL"] !== undefined ? parseInt(tcPrAttrs["@_marL"], 10) / EMU_PER_PX : 8;
          const padR = tcPrAttrs["@_marR"] !== undefined ? parseInt(tcPrAttrs["@_marR"], 10) / EMU_PER_PX : 8;
          const padT = tcPrAttrs["@_marT"] !== undefined ? parseInt(tcPrAttrs["@_marT"], 10) / EMU_PER_PX : 4;
          const padB = tcPrAttrs["@_marB"] !== undefined ? parseInt(tcPrAttrs["@_marB"], 10) / EMU_PER_PX : 4;
          const vAlignMap = { t: "top", ctr: "middle", b: "bottom" };
          const tx = parseTxBody(firstChild(tc, "txBody"), null, ctx.themeColors, "#1E293B");
          cells.push({
            colSpan,
            rowSpan,
            fill: fill === "transparent" ? null : fill,
            borders: { l: bL, r: bR, t: bT, b: bB },
            pad: [Number(padT.toFixed(1)), Number(padR.toFixed(1)), Number(padB.toFixed(1)), Number(padL.toFixed(1))],
            vAlign: vAlignMap[tcPrAttrs["@_anchor"]] || "middle",
            text: tx
          });
        }
        rows.push({ h: hPx, cells });
      }
      elements.push({ type: "table", box, cols: colsPx, rows });
    } else if (t === "grpSp") {
      const xfrm = firstChild(firstChild(ch, "grpSpPr"), "xfrm");
      const off = firstChild(xfrm, "off");
      const ext = firstChild(xfrm, "ext");
      const chOff = firstChild(xfrm, "chOff");
      const chExt = firstChild(xfrm, "chExt");
      if (off && ext && chOff && chExt) {
        const gx = parseInt(attrsOf(off)["@_x"] || "0", 10);
        const gy = parseInt(attrsOf(off)["@_y"] || "0", 10);
        const gw = parseInt(attrsOf(ext)["@_cx"] || "1", 10) || 1;
        const gh = parseInt(attrsOf(ext)["@_cy"] || "1", 10) || 1;
        const cx = parseInt(attrsOf(chOff)["@_x"] || "0", 10);
        const cy = parseInt(attrsOf(chOff)["@_y"] || "0", 10);
        const cw = parseInt(attrsOf(chExt)["@_cx"] || "1", 10) || 1;
        const chH = parseInt(attrsOf(chExt)["@_cy"] || "1", 10) || 1;
        const childMap = (x, y, w, h) =>
          mapRect(gx + ((x - cx) * gw) / cw, gy + ((y - cy) * gh) / chH, (w * gw) / cw, (h * gh) / chH);
        elements.push(...parseSpTree(ch, ctx, childMap));
      } else {
        elements.push(...parseSpTree(ch, ctx, mapRect));
      }
    }
  }
  return elements;
}

function parseRelsMap(xmlStr) {
  const doc = xmlSimple.parse(xmlStr);
  let rels = doc.Relationships?.Relationship || [];
  if (!Array.isArray(rels)) rels = [rels];
  const map = {};
  for (const r of rels) {
    if (r && r["@_Id"]) map[r["@_Id"]] = { target: r["@_Target"], type: r["@_Type"] || "" };
  }
  return map;
}

function resolveZipPath(baseDir, relTarget) {
  if (!relTarget) return "";
  if (relTarget.startsWith("/")) return relTarget.slice(1);
  return path.posix.normalize(path.posix.join(baseDir, relTarget));
}

function cleanSpeakerNotes(rawNotes) {
  if (!rawNotes) return "";
  return rawNotes
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^\d+$/.test(l))
    .join("\n")
    .trim();
}

/**
 * Compile a PowerPoint .pptx Buffer into structured vector slide JSON.
 * @param {Buffer} pptxBuf
 * @param {(zipPath: string, buf: Buffer, ext: string, hash: string) => Promise<string>} saveMediaFn
 * @param {object} meta
 */
export async function compilePptxBuffer(pptxBuf, saveMediaFn, meta = {}) {
  const deckHash = crypto.createHash("sha1").update(pptxBuf).digest("hex").slice(0, 12);
  const zip = await JSZip.loadAsync(pptxBuf);

  const themeColors = {
    dk1: "#000000", lt1: "#FFFFFF", dk2: "#1F497D", lt2: "#EEECE1",
    accent1: "#4F81BD", accent2: "#C0504D", accent3: "#9BBB59",
    accent4: "#8064A2", accent5: "#4BACC6", accent6: "#F79646",
    hlink: "#0000FF", folHlink: "#800080"
  };
  const themeFile = zip.file("ppt/theme/theme1.xml");
  if (themeFile) {
    const themeOrd = parseXmlOrdered(await themeFile.async("string"));
    const themeRoot = themeOrd.find((n) => nodeTag(n) === "theme");
    const clrScheme = firstChild(firstChild(themeRoot, "themeElements"), "clrScheme");
    for (const k of Object.keys(themeColors)) {
      const col = resolveColorFromContainer(firstChild(clrScheme, k), themeColors);
      if (col) themeColors[k] = col;
    }
  }

  const presDoc = xmlSimple.parse(await zip.file("ppt/presentation.xml").async("string"));
  const presRoot = presDoc["p:presentation"] || presDoc.presentation;
  const sldSz = presRoot["p:sldSz"] || presRoot.sldSz || {};
  const stageW = Math.round(parseInt(sldSz["@_cx"] || "12192000", 10) / EMU_PER_PX);
  const stageH = Math.round(parseInt(sldSz["@_cy"] || "6858000", 10) / EMU_PER_PX);

  const presRels = parseRelsMap(await zip.file("ppt/_rels/presentation.xml.rels").async("string"));
  let sldIdEntries = presRoot["p:sldIdLst"]?.["p:sldId"] || presRoot.sldIdLst?.sldId || [];
  if (!Array.isArray(sldIdEntries)) sldIdEntries = [sldIdEntries];

  const savedMediaCache = new Map();
  const slides = [];
  let thankYouPassed = false;

  for (let i = 0; i < sldIdEntries.length; i++) {
    const entry = sldIdEntries[i];
    const sldId = String(entry["@_id"]);
    const rId = entry["@_r:id"];
    const rel = presRels[rId];
    if (!rel) continue;
    const slideZipPath = resolveZipPath("ppt", rel.target);
    const slideFile = zip.file(slideZipPath);
    if (!slideFile) continue;

    const slideFileName = path.posix.basename(slideZipPath);
    const slideRelsPath = path.posix.join(path.posix.dirname(slideZipPath), "_rels", `${slideFileName}.rels`);
    const slideRelsFile = zip.file(slideRelsPath);
    const slideRels = slideRelsFile ? parseRelsMap(await slideRelsFile.async("string")) : {};

    const mediaByRel = {};
    let speakerNotes = "";

    for (const [srId, sRel] of Object.entries(slideRels)) {
      const targetZipPath = resolveZipPath(path.posix.dirname(slideZipPath), sRel.target);
      if (sRel.type.includes("/image")) {
        const imgFile = zip.file(targetZipPath);
        if (!imgFile) continue;
        if (!savedMediaCache.has(targetZipPath)) {
          const buf = await imgFile.async("nodebuffer");
          const ext = path.posix.extname(targetZipPath).toLowerCase() || ".png";
          const imgHash = crypto.createHash("md5").update(buf).digest("hex").slice(0, 10);
          const url = await saveMediaFn(targetZipPath, buf, ext, imgHash);
          savedMediaCache.set(targetZipPath, url);
        }
        mediaByRel[srId] = savedMediaCache.get(targetZipPath);
      } else if (sRel.type.includes("/notesSlide")) {
        const notesFile = zip.file(targetZipPath);
        if (notesFile) {
          const notesOrd = parseXmlOrdered(await notesFile.async("string"));
          const nRoot = notesOrd.find((n) => nodeTag(n) === "notes");
          const spTree = firstChild(firstChild(nRoot, "cSld"), "spTree");
          const noteChunks = [];
          for (const sp of childrenOf(spTree, "sp")) {
            const ph = firstChild(firstChild(firstChild(sp, "nvSpPr"), "nvPr"), "ph");
            const phType = ph ? attrsOf(ph)["@_type"] : "";
            if (phType === "sldNum" || phType === "hdr" || phType === "ftr") continue;
            const tx = parseTxBody(firstChild(sp, "txBody"), null, themeColors);
            if (tx && tx.plainText) noteChunks.push(tx.plainText);
          }
          speakerNotes = cleanSpeakerNotes(noteChunks.join("\n"));
        }
      }
    }

    const slideOrd = parseXmlOrdered(await slideFile.async("string"));
    const cSld = firstChild(slideOrd.find((n) => nodeTag(n) === "sld"), "cSld");

    let background = "#FFFFFF";
    const bgNode = firstChild(cSld, "bg");
    if (bgNode) {
      const resolvedBg = resolveFill(firstChild(bgNode, "bgPr"), null, themeColors);
      if (resolvedBg && resolvedBg !== "transparent") background = resolvedBg;
    }

    const ctx = { themeColors, mediaByRel, slideTexts: [] };
    const elements = parseSpTree(firstChild(cSld, "spTree"), ctx);

    const topCandidates = ctx.slideTexts
      .map((t) => ({ ...t, text: t.text.replace(/\s+/g, " ").trim() }))
      .filter((t) => t.text && !/^\d+\s*\/\s*\d+$/.test(t.text));
    const headerPool = topCandidates.filter((t) => t.y < 110 && t.text.length >= 5);
    let derivedTitle = `Slide ${i + 1}`;
    let derivedBadge = "";
    if (headerPool.length > 0) {
      const largest = [...headerPool].sort((a, b) => b.maxPt - a.maxPt || a.y - b.y)[0];
      derivedTitle = largest.text.length > 115 ? largest.text.slice(0, 112) + "..." : largest.text;
      const badgeCand = headerPool
        .filter((t) => t !== largest && t.y <= largest.y + 10 && t.text.length <= 80)
        .sort((a, b) => a.y - b.y)[0];
      if (badgeCand) derivedBadge = badgeCand.text;
    } else if (topCandidates.length > 0) {
      const largestTop = [...topCandidates.filter((t) => t.y < 260)].sort(
        (a, b) => b.maxPt - a.maxPt || a.y - b.y
      )[0];
      derivedTitle = (largestTop || topCandidates[0]).text.slice(0, 115);
    }
    const isExplicitAppendixBadge = topCandidates.some(
      (t) => (t.y < 90 || t.y > 650) && /^(APPENDIX|PHỤ LỤC)\b/i.test(t.text)
    );
    const combinedUpper = `${derivedBadge} ${derivedTitle}`.toUpperCase();
    const isAppendix = thankYouPassed || isExplicitAppendixBadge;

    if (
      !thankYouPassed &&
      (combinedUpper.includes("CẢM ƠN QUÝ THẦY CÔ") || combinedUpper.includes("TRÂN TRỌNG CẢM ƠN"))
    ) {
      thankYouPassed = true;
    }

    const seed = SEED_BY_SLD_ID[sldId];
    slides.push({
      index: i,
      num: i + 1,
      key: `sld_${sldId}`,
      sldId,
      isAppendix,
      group: seed ? seed.group : isAppendix ? "PHỤ LỤC" : derivedBadge.slice(0, 28) || "SLIDE",
      title: derivedTitle,
      defaultSpeech: seed ? seed.speech : speakerNotes || `[Nội dung thuyết trình cho ${derivedTitle}]`,
      defaultDur: seed ? seed.dur : isAppendix ? 20 : 18,
      defaultHook: seed ? seed.hook : derivedBadge || derivedTitle,
      defaultBreath: seed
        ? seed.breath
        : isAppendix
        ? "Slide phụ lục phục vụ trả lời câu hỏi phản biện 3 phút."
        : "Giữ nhịp nói tự nhiên, rõ chữ.",
      background,
      elements
    });
  }

  const mainCount = slides.filter((s) => !s.isAppendix).length;
  return {
    deckHash,
    pptxFileName: meta.pptxFileName || "slides.pptx",
    source: meta.source || "build",
    gitCommitSha: meta.gitCommitSha || "",
    compiledAt: new Date().toISOString(),
    stageW,
    stageH,
    totalSlides: slides.length,
    mainSlidesCount: mainCount,
    mediaCount: savedMediaCache.size,
    slides
  };
}
