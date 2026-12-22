// High-Fidelity 16:9 Vector Slide Stage Renderer (renders compiled slides.pptx OpenXML geometry)

export function mountStageScaler(viewportEl, stageEl, stageW = 1280, stageH = 720) {
  stageEl.style.width = `${stageW}px`;
  stageEl.style.height = `${stageH}px`;

  const updateScale = () => {
    const rect = viewportEl.getBoundingClientRect();
    const pad = 16;
    const availW = Math.max(120, rect.width - pad);
    const availH = Math.max(90, rect.height - pad);
    const scale = Math.min(availW / stageW, availH / stageH);
    stageEl.style.transform = `scale(${scale.toFixed(4)})`;
  };

  const ro = new ResizeObserver(updateScale);
  ro.observe(viewportEl);
  window.addEventListener("resize", updateScale);
  requestAnimationFrame(updateScale);
  return updateScale;
}

function buildTextBodyEl(txBody) {
  const wrap = document.createElement("div");
  wrap.className = "pptx-txbody";
  wrap.style.justifyContent = txBody.vAlign || "flex-start";
  const [pt, pr, pb, pl] = txBody.pad || [4.8, 9.6, 4.8, 9.6];
  wrap.style.padding = `${pt}px ${pr}px ${pb}px ${pl}px`;
  if (!txBody.wrap) wrap.style.whiteSpace = "nowrap";

  for (const p of txBody.paragraphs || []) {
    const pEl = document.createElement("div");
    pEl.className = "pptx-p";
    pEl.style.textAlign = p.align || "left";
    pEl.style.lineHeight = String(p.lineHeight || 1.24);
    if (p.spaceBefore) pEl.style.marginTop = `${p.spaceBefore}px`;
    if (p.spaceAfter) pEl.style.marginBottom = `${p.spaceAfter}px`;
    if (p.marL) pEl.style.paddingLeft = `${p.marL}px`;
    if (p.indent) pEl.style.textIndent = `${p.indent}px`;

    if (!p.runs || p.runs.length === 0) {
      pEl.innerHTML = "&nbsp;";
      pEl.style.fontSize = "12px";
      wrap.appendChild(pEl);
      continue;
    }

    if (p.bullet) {
      const bSpan = document.createElement("span");
      bSpan.textContent = `${p.bullet} `;
      const firstRun = p.runs.find((r) => !r.br);
      if (firstRun) {
        bSpan.style.fontSize = `${((firstRun.pt || 16) * (96 / 72)).toFixed(2)}px`;
        bSpan.style.color = firstRun.color || "#111827";
        bSpan.style.fontWeight = firstRun.b ? "700" : "400";
      }
      pEl.appendChild(bSpan);
    }

    for (const r of p.runs) {
      if (r.br) {
        pEl.appendChild(document.createElement("br"));
        continue;
      }
      const span = document.createElement("span");
      const px = (r.pt || 16) * (96 / 72);
      span.style.fontSize = `${px.toFixed(2)}px`;
      span.style.fontWeight = r.b ? "700" : "400";
      if (r.i) span.style.fontStyle = "italic";
      if (r.u) span.style.textDecoration = "underline";
      span.style.color = r.color || "#111827";
      span.style.fontFamily = `"${r.font || "Segoe UI"}", "Segoe UI", Inter, Arial, sans-serif`;
      span.textContent = r.text;
      pEl.appendChild(span);
    }
    wrap.appendChild(pEl);
  }
  return wrap;
}

function applyBoxGeometry(el, box) {
  el.style.left = `${box.x}px`;
  el.style.top = `${box.y}px`;
  el.style.width = `${box.w}px`;
  el.style.height = `${box.h}px`;
  const transforms = [];
  if (box.rot) transforms.push(`rotate(${box.rot}deg)`);
  if (box.flipH) transforms.push("scaleX(-1)");
  if (box.flipV) transforms.push("scaleY(-1)");
  if (transforms.length) el.style.transform = transforms.join(" ");
}

function borderCss(b) {
  if (!b) return "none";
  return `${b.width}px ${b.dash || "solid"} ${b.color || "#CBD5E1"}`;
}

export function renderPptxSlide(stageEl, slide) {
  stageEl.innerHTML = "";
  if (!slide) return;
  stageEl.style.background = slide.background || "#FFFFFF";

  const frag = document.createDocumentFragment();

  for (const item of slide.elements || []) {
    if (item.type === "shape") {
      const div = document.createElement("div");
      div.className = "pptx-el pptx-shape";
      applyBoxGeometry(div, item.box);
      if (item.radius) {
        div.style.borderRadius = item.radius >= 9000 ? "50%" : `${item.radius}px`;
      }
      if (item.fill && item.fill !== "transparent") {
        div.style.background = item.fill;
      }
      if (item.stroke) {
        div.style.border = borderCss(item.stroke);
      }
      if (item.text) {
        div.appendChild(buildTextBodyEl(item.text));
      }
      frag.appendChild(div);
    } else if (item.type === "line") {
      const svgNS = "http://www.w3.org/2000/svg";
      const pad = 10;
      const w = Math.max(2, item.box.w);
      const h = Math.max(2, item.box.h);
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("class", "pptx-el pptx-line");
      svg.style.left = `${item.box.x - pad}px`;
      svg.style.top = `${item.box.y - pad}px`;
      svg.style.width = `${w + pad * 2}px`;
      svg.style.height = `${h + pad * 2}px`;
      svg.style.overflow = "visible";

      const st = item.stroke || { width: 1.5, color: "#475569", dash: "solid" };
      const uid = "arr_" + Math.random().toString(36).slice(2, 9);
      if (st.headArrow || st.tailArrow) {
        const defs = document.createElementNS(svgNS, "defs");
        const marker = document.createElementNS(svgNS, "marker");
        marker.setAttribute("id", uid);
        marker.setAttribute("markerWidth", "8");
        marker.setAttribute("markerHeight", "8");
        marker.setAttribute("refX", "6");
        marker.setAttribute("refY", "4");
        marker.setAttribute("orient", "auto-start-reverse");
        const path = document.createElementNS(svgNS, "path");
        path.setAttribute("d", "M 0 1 L 7 4 L 0 7 z");
        path.setAttribute("fill", st.color);
        marker.appendChild(path);
        defs.appendChild(marker);
        svg.appendChild(defs);
      }

      const line = document.createElementNS(svgNS, "line");
      const x1 = item.box.flipH ? pad + item.box.w : pad;
      const y1 = item.box.flipV ? pad + item.box.h : pad;
      const x2 = item.box.flipH ? pad : pad + item.box.w;
      const y2 = item.box.flipV ? pad : pad + item.box.h;
      line.setAttribute("x1", String(x1));
      line.setAttribute("y1", String(y1));
      line.setAttribute("x2", String(x2));
      line.setAttribute("y2", String(y2));
      line.setAttribute("stroke", st.color);
      line.setAttribute("stroke-width", String(st.width));
      if (st.dash === "dashed") line.setAttribute("stroke-dasharray", "6,4");
      if (st.headArrow) line.setAttribute("marker-start", `url(#${uid})`);
      if (st.tailArrow) line.setAttribute("marker-end", `url(#${uid})`);
      svg.appendChild(line);
      frag.appendChild(svg);
    } else if (item.type === "pic") {
      const wrap = document.createElement("div");
      wrap.className = "pptx-el pptx-pic";
      applyBoxGeometry(wrap, item.box);
      if (item.stroke) wrap.style.border = borderCss(item.stroke);

      const img = document.createElement("img");
      img.src = item.src;
      img.decoding = "async";
      img.draggable = false;
      if (item.crop) {
        const visW = Math.max(0.05, 1 - (item.crop.l || 0) - (item.crop.r || 0));
        const visH = Math.max(0.05, 1 - (item.crop.t || 0) - (item.crop.b || 0));
        img.style.position = "absolute";
        img.style.width = `${(100 / visW).toFixed(2)}%`;
        img.style.height = `${(100 / visH).toFixed(2)}%`;
        img.style.left = `${(-(item.crop.l || 0) * (100 / visW)).toFixed(2)}%`;
        img.style.top = `${(-(item.crop.t || 0) * (100 / visH)).toFixed(2)}%`;
        img.style.objectFit = "fill";
      } else {
        img.style.width = "100%";
        img.style.height = "100%";
        img.style.objectFit = "fill";
      }
      wrap.appendChild(img);
      frag.appendChild(wrap);
    } else if (item.type === "table") {
      const wrap = document.createElement("div");
      wrap.className = "pptx-el pptx-table-wrap";
      applyBoxGeometry(wrap, item.box);

      const tbl = document.createElement("table");
      tbl.className = "pptx-table";
      if (item.cols && item.cols.length) {
        const cg = document.createElement("colgroup");
        for (const cw of item.cols) {
          const col = document.createElement("col");
          col.style.width = `${cw}px`;
          cg.appendChild(col);
        }
        tbl.appendChild(cg);
      }

      const tbody = document.createElement("tbody");
      for (const r of item.rows || []) {
        const tr = document.createElement("tr");
        if (r.h) tr.style.height = `${r.h}px`;
        for (const c of r.cells || []) {
          if (c.skip) continue;
          const td = document.createElement("td");
          if (c.colSpan > 1) td.colSpan = c.colSpan;
          if (c.rowSpan > 1) td.rowSpan = c.rowSpan;
          if (c.fill) td.style.background = c.fill;
          if (c.borders) {
            if (c.borders.l) td.style.borderLeft = borderCss(c.borders.l);
            if (c.borders.r) td.style.borderRight = borderCss(c.borders.r);
            if (c.borders.t) td.style.borderTop = borderCss(c.borders.t);
            if (c.borders.b) td.style.borderBottom = borderCss(c.borders.b);
          }
          td.style.verticalAlign = c.vAlign || "middle";
          const [pt, pr, pb, pl] = c.pad || [4, 8, 4, 8];
          td.style.padding = `${pt}px ${pr}px ${pb}px ${pl}px`;
          if (c.text) {
            const txEl = buildTextBodyEl(c.text);
            txEl.style.padding = "0";
            txEl.style.height = "auto";
            td.appendChild(txEl);
          }
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      wrap.appendChild(tbl);
      frag.appendChild(wrap);
    }
  }

  stageEl.appendChild(frag);
}
