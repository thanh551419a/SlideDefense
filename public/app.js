import { mountStageScaler, renderPptxSlide } from "./pptx-stage.js";

// ============================================================================
// 1. Local & Cookie Persistence Helpers (used whenever Co-Presentation is OFF)
// ============================================================================
const SOLO_STORAGE_KEY = "spike_rehearsal_solo_v1";
const PROFILE_STORAGE_KEY = "spike_rehearsal_profile_v1";

function setCookie(name, val, days = 30) {
  try {
    const exp = new Date(Date.now() + days * 86400 * 1000).toUTCString();
    document.cookie = `${name}=${encodeURIComponent(val)}; expires=${exp}; path=/; SameSite=Lax`;
  } catch {
    // ignore
  }
}

function getCookie(name) {
  try {
    const prefix = `${name}=`;
    for (const part of document.cookie.split(";")) {
      const c = part.trim();
      if (c.startsWith(prefix)) return decodeURIComponent(c.slice(prefix.length));
    }
  } catch {
    // ignore
  }
  return null;
}

function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY) || getCookie(PROFILE_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {
    clientId: "u_" + Math.random().toString(36).slice(2, 10),
    actorName: "Thành viên",
    fontSize: 23,
    showCues: true,
    coPresentMode: false
  };
}

function saveProfile(p) {
  const str = JSON.stringify(p);
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, str);
  } catch {
    // ignore
  }
  setCookie(PROFILE_STORAGE_KEY, str);
}

function loadSoloState() {
  try {
    const raw = localStorage.getItem(SOLO_STORAGE_KEY) || getCookie(SOLO_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { slideKey: "sld_256", deckFilter: "main", actualMs: {} };
}

function saveSoloState(st) {
  const compact = {
    slideKey: st.slideKey,
    deckFilter: st.deckFilter,
    actualMs: st.actualMs
  };
  const str = JSON.stringify(compact);
  try {
    localStorage.setItem(SOLO_STORAGE_KEY, str);
  } catch {
    // ignore
  }
  // Keep cookie compact (<3.5KB)
  const cookieCompact = {
    slideKey: st.slideKey,
    deckFilter: st.deckFilter,
    actualMs: Object.fromEntries(
      Object.entries(st.actualMs || {})
        .filter(([, v]) => v > 0)
        .slice(0, 45)
        .map(([k, v]) => [k, Math.round(v)])
    )
  };
  setCookie(SOLO_STORAGE_KEY, JSON.stringify(cookieCompact));
}

// ============================================================================
// 2. Application State
// ============================================================================
const urlParams = new URLSearchParams(window.location.search);
const ROOM_ID = urlParams.get("room") || "default";

const profile = loadProfile();
const solo = loadSoloState();

let deck = null;
let visibleSlides = [];
let idx = 0;

// Shared script overrides synced across EVERYONE viewing the site
let scriptsVersion = 0;
let scriptOverrides = {}; // { [slideKey]: { speech, hook, dur, updatedBy, updatedAt } }

// Solo timer state (used when coPresentMode === false)
let soloRunning = false;
let soloLastFrameMs = 0;
let soloActualMs = { ...(solo.actualMs || {}) };

// Live Co-Presentation state (synced to Vercel when coPresentMode === true)
let coPresentMode = !!profile.coPresentMode;
let liveVersion = 0;
let clockOffsetMs = 0; // serverNowMs - Date.now()
let liveState = {
  slideKey: "sld_256",
  slideIdx: 0,
  deckFilter: "main",
  running: false,
  runStartedAtServerMs: 0,
  baseActualMs: {},
  actorName: "",
  lastAction: ""
};

let isEditing = false;
let saveDebounceTimer = null;
let pendingRemoteItem = null;
let lastLocalSaveTs = 0;

// ============================================================================
// 3. DOM References
// ============================================================================
const el = {
  modePill: document.getElementById("modePill"),
  coModeToggle: document.getElementById("coModeToggle"),
  actorNameInput: document.getElementById("actorNameInput"),
  deckFilterSelect: document.getElementById("deckFilterSelect"),
  presenceBadge: document.getElementById("presenceBadge"),
  liveActivityText: document.getElementById("liveActivityText"),
  totalTimer: document.getElementById("totalTimer"),
  totalTarget: document.getElementById("totalTarget"),
  slideTimer: document.getElementById("slideTimer"),
  slideTarget: document.getElementById("slideTarget"),
  toggleRunBtn: document.getElementById("toggleRunBtn"),
  resetSlideBtn: document.getElementById("resetSlideBtn"),
  resetAllBtn: document.getElementById("resetAllBtn"),
  reportBtn: document.getElementById("reportBtn"),
  fontDecBtn: document.getElementById("fontDecBtn"),
  fontIncBtn: document.getElementById("fontIncBtn"),
  fontSlider: document.getElementById("fontSlider"),
  cueToggle: document.getElementById("cueToggle"),
  slideViewport: document.getElementById("slideViewport"),
  pptxStage: document.getElementById("pptxStage"),
  deckSourceTag: document.getElementById("deckSourceTag"),
  prevSlideBtn: document.getElementById("prevSlideBtn"),
  nextSlideBtn: document.getElementById("nextSlideBtn"),
  slideCounter: document.getElementById("slideCounter"),
  scriptPanel: document.getElementById("scriptPanel"),
  slideBadge: document.getElementById("slideBadge"),
  slideTitle: document.getElementById("slideTitle"),
  slideMetaRight: document.getElementById("slideMetaRight"),
  editToggleBtn: document.getElementById("editToggleBtn"),
  hookStrip: document.getElementById("hookStrip"),
  slideProg: document.getElementById("slideProg"),
  scriptBody: document.getElementById("scriptBody"),
  editorBox: document.getElementById("editorBox"),
  conflictBanner: document.getElementById("conflictBanner"),
  conflictText: document.getElementById("conflictText"),
  applyRemoteBtn: document.getElementById("applyRemoteBtn"),
  restoreDefaultBtn: document.getElementById("restoreDefaultBtn"),
  doneEditBtn: document.getElementById("doneEditBtn"),
  editHookInput: document.getElementById("editHookInput"),
  editDurInput: document.getElementById("editDurInput"),
  editSpeechArea: document.getElementById("editSpeechArea"),
  breathNote: document.getElementById("breathNote"),
  syncStatusText: document.getElementById("syncStatusText"),
  timingList: document.getElementById("timingList"),
  summaryModal: document.getElementById("summaryModal"),
  summaryBody: document.getElementById("summaryBody"),
  closeModalBtn: document.getElementById("closeModalBtn")
};

// ============================================================================
// 4. Data Helpers
// ============================================================================
function fmtMMSS(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function countWords(speech) {
  const cleaned = String(speech || "").replace(/\[[^\]]+\]/g, " ").trim();
  return cleaned ? cleaned.split(/\s+/).length : 0;
}

function getEffectiveSlideData(slide) {
  const ov = scriptOverrides[slide.key] || {};
  return {
    key: slide.key,
    num: slide.num,
    group: slide.group,
    title: ov.titleOverride || slide.title,
    speech: ov.speech !== undefined ? ov.speech : slide.defaultSpeech,
    hook: ov.hook !== undefined ? ov.hook : slide.defaultHook,
    dur: ov.dur !== undefined ? ov.dur : slide.defaultDur,
    breath: ov.breath !== undefined ? ov.breath : slide.defaultBreath,
    isEdited: ov.speech !== undefined || ov.hook !== undefined || ov.dur !== undefined,
    updatedBy: ov.updatedBy || "",
    updatedAt: ov.updatedAt || 0
  };
}

function getActiveDeckFilter() {
  return coPresentMode ? liveState.deckFilter || "main" : solo.deckFilter || "main";
}

function rebuildVisibleSlides(preferredKey = null) {
  if (!deck) return;
  const filter = getActiveDeckFilter();
  el.deckFilterSelect.value = filter;
  visibleSlides =
    filter === "main"
      ? deck.slides.filter((s) => !s.isAppendix)
      : [...deck.slides];
  if (visibleSlides.length === 0) visibleSlides = [...deck.slides];

  const targetKey =
    preferredKey ||
    (coPresentMode ? liveState.slideKey : solo.slideKey) ||
    visibleSlides[0].key;
  const found = visibleSlides.findIndex((s) => s.key === targetKey);
  idx = found >= 0 ? found : Math.min(idx, visibleSlides.length - 1);
}

function getActualMsForKey(slideKey) {
  if (!coPresentMode) {
    return soloActualMs[slideKey] || 0;
  }
  const base = liveState.baseActualMs?.[slideKey] || 0;
  if (liveState.running && liveState.slideKey === slideKey && liveState.runStartedAtServerMs > 0) {
    const nowServer = Date.now() + clockOffsetMs;
    const elapsed = Math.max(0, nowServer - liveState.runStartedAtServerMs);
    return base + elapsed;
  }
  return base;
}

function getTotalPlannedSec() {
  return visibleSlides.reduce((acc, s) => acc + getEffectiveSlideData(s).dur, 0);
}

function getCumulativePlannedSec(uptoIdx) {
  let sum = 0;
  for (let i = 0; i <= uptoIdx && i < visibleSlides.length; i++) {
    sum += getEffectiveSlideData(visibleSlides[i]).dur;
  }
  return sum;
}

function isTimerRunning() {
  return coPresentMode ? !!liveState.running : soloRunning;
}

function formatSpeechHTML(raw) {
  let h = String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br><br>");
  h = h.replace(/\[Ngắt nhẹ\]/g, '<span class="cue cue-pause">⏸ Ngắt nhẹ</span>');
  h = h.replace(/\[Lấy hơi\]/g, '<span class="cue cue-breath">💨 Lấy hơi</span>');
  h = h.replace(/\[Nhấn giọng\]/g, '<span class="cue cue-emph">★ Nhấn giọng</span>');
  h = h.replace(/\[Chỉ vào sơ đồ\]/g, '<span class="cue cue-point">👉 Chỉ vào sơ đồ</span>');
  return h;
}

// ============================================================================
// 5. Rendering UI
// ============================================================================
let forceStageScale = null;

function renderModeBadge() {
  el.coModeToggle.checked = coPresentMode;
  if (coPresentMode) {
    el.modePill.textContent = "📡 THUYẾT TRÌNH CÙNG NHAU (VERCEL LIVE)";
    el.modePill.classList.add("co-active");
  } else {
    el.modePill.textContent = "👤 TỰ LUYỆN (LƯU LOCAL / COOKIE)";
    el.modePill.classList.remove("co-active");
    el.liveActivityText.textContent = "";
  }

  const running = isTimerRunning();
  if (running) {
    el.toggleRunBtn.textContent = "⏸ Tạm dừng (Space)";
    el.toggleRunBtn.className = "btn btn-pause";
  } else {
    const anyTime = visibleSlides.some((s) => getActualMsForKey(s.key) > 50);
    el.toggleRunBtn.textContent = anyTime ? "▶ Tiếp tục (Space)" : "▶ Bắt đầu (Space)";
    el.toggleRunBtn.className = "btn btn-start";
  }
}

function renderCurrentSlide(rerenderStage = true) {
  if (!visibleSlides.length) return;
  const rawSlide = visibleSlides[idx];
  const d = getEffectiveSlideData(rawSlide);

  if (rerenderStage) {
    renderPptxSlide(el.pptxStage, rawSlide);
    if (forceStageScale) forceStageScale();
  }

  el.slideCounter.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(
    visibleSlides.length
  ).padStart(2, "0")}`;
  el.slideBadge.textContent = `SLIDE ${String(idx + 1).padStart(2, "0")} · ${d.group}`;
  el.slideTitle.textContent = d.title;

  const words = countWords(d.speech);
  const cumStr = fmtMMSS(getCumulativePlannedSec(idx));
  el.slideMetaRight.textContent = `${words} từ · Tích lũy: ${cumStr}`;
  el.slideTarget.textContent = `/ ${d.dur}s`;
  el.totalTarget.textContent = `/ ${fmtMMSS(getTotalPlannedSec())} (Trần 10:00)`;
  el.hookStrip.textContent = `🧠 Neo học thuộc: ${d.hook}`;
  el.scriptBody.innerHTML = formatSpeechHTML(d.speech);
  el.breathNote.textContent = `💡 ${d.breath}`;

  if (d.updatedBy && d.updatedAt) {
    const tStr = new Date(d.updatedAt).toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    el.syncStatusText.textContent = `☁️ Đã lưu đồng bộ · Sửa bởi ${d.updatedBy} (${tStr})`;
  } else {
    el.syncStatusText.textContent = "☁️ Kịch bản chuẩn từ slides.pptx (Nhấp ✏️ để sửa trực tiếp)";
  }
}

function renderSidebar() {
  if (!visibleSlides.length) return;
  el.timingList.innerHTML = visibleSlides
    .map((rawSlide, i) => {
      const d = getEffectiveSlideData(rawSlide);
      const actSec = getActualMsForKey(rawSlide.key) / 1000;
      let cls = "";
      if (actSec > 0.2) {
        if (actSec <= d.dur + 2) cls = "good";
        else if (actSec <= d.dur + 6) cls = "warn";
        else cls = "over";
      }
      const actTxt = actSec > 0.1 ? `${actSec.toFixed(1)}s` : "—";
      return `
        <div class="t-row ${i === idx ? "active" : ""} ${d.isEdited ? "edited-mark" : ""}" data-idx="${i}">
          <span class="t-num" style="font-weight:800;font-family:Consolas,monospace;">S${String(
            i + 1
          ).padStart(2, "0")}</span>
          <span class="t-title" title="${d.title.replace(/"/g, "&quot;")}">${d.title}</span>
          <span class="t-plan">${d.dur}s</span>
          <span class="t-act ${cls}">${actTxt}</span>
        </div>`;
    })
    .join("");
}

function updateTimersUI() {
  if (!visibleSlides.length) return;
  const rawSlide = visibleSlides[idx];
  const d = getEffectiveSlideData(rawSlide);

  const totSec =
    visibleSlides.reduce((acc, s) => acc + getActualMsForKey(s.key), 0) / 1000;
  const curSec = getActualMsForKey(rawSlide.key) / 1000;
  const totalPlanned = getTotalPlannedSec();

  el.totalTimer.textContent = fmtMMSS(totSec);
  el.totalTimer.style.color =
    totSec > 600 ? "#EF4444" : totSec > totalPlanned + 30 ? "#F59E0B" : "#FFFFFF";

  el.slideTimer.textContent = `${curSec.toFixed(1)}s`;
  el.slideTimer.style.color =
    curSec > d.dur + 5 ? "#EF4444" : curSec > d.dur ? "#F59E0B" : "#10B981";

  const pct = Math.min(100, (curSec / Math.max(1, d.dur)) * 100);
  el.slideProg.style.width = `${pct}%`;
  el.slideProg.style.backgroundColor =
    curSec > d.dur + 5 ? "#EF4444" : curSec > d.dur ? "#F59E0B" : "#10B981";

  const actCells = el.timingList.querySelectorAll(".t-act");
  if (actCells[idx]) {
    actCells[idx].textContent = curSec > 0.1 ? `${curSec.toFixed(1)}s` : "—";
    actCells[idx].className =
      "t-act " +
      (curSec <= 0.2 ? "" : curSec <= d.dur + 2 ? "good" : curSec <= d.dur + 6 ? "warn" : "over");
  }
}

function renderAll(rerenderStage = true) {
  renderModeBadge();
  renderCurrentSlide(rerenderStage);
  renderSidebar();
  updateTimersUI();
}

// ============================================================================
// 6. Inline Editor & Real-Time Script Sync
// ============================================================================
function openEditor() {
  if (!visibleSlides.length) return;
  isEditing = true;
  pendingRemoteItem = null;
  el.conflictBanner.style.display = "none";
  const d = getEffectiveSlideData(visibleSlides[idx]);
  el.editHookInput.value = d.hook;
  el.editDurInput.value = String(d.dur);
  el.editSpeechArea.value = d.speech;

  el.scriptBody.style.display = "none";
  el.editorBox.classList.add("open");
  el.scriptPanel.classList.add("editing");
  el.editToggleBtn.textContent = "✓ Đóng khung sửa";
  el.editSpeechArea.focus();
}

function closeEditor() {
  if (!isEditing) return;
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
    pushScriptEditNow();
  }
  isEditing = false;
  pendingRemoteItem = null;
  el.conflictBanner.style.display = "none";
  el.editorBox.classList.remove("open");
  el.scriptBody.style.display = "";
  el.scriptPanel.classList.remove("editing");
  el.editToggleBtn.textContent = "✏️ Sửa lời đọc";
  renderAll(false);
}

async function pushScriptEditNow() {
  if (!visibleSlides.length) return;
  const curSlide = visibleSlides[idx];
  const speech = el.editSpeechArea.value;
  const hook = el.editHookInput.value.trim();
  const dur = Math.max(5, Math.min(300, parseInt(el.editDurInput.value || "18", 10) || 18));
  const actorName = profile.actorName || "Thành viên";

  // Optimistic local apply
  scriptOverrides[curSlide.key] = {
    ...(scriptOverrides[curSlide.key] || {}),
    speech,
    hook,
    dur,
    updatedBy: actorName,
    updatedAt: Date.now()
  };
  lastLocalSaveTs = Date.now();
  el.syncStatusText.textContent = "⏳ Đang đồng bộ lên Vercel...";
  renderSidebar();
  updateTimersUI();

  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_script",
        room: ROOM_ID,
        clientId: profile.clientId,
        actorName,
        slideKey: curSlide.key,
        speech,
        hook,
        dur
      })
    });
    const data = await res.json();
    if (data.ok && data.scripts) {
      if (data.serverNowMs) clockOffsetMs = data.serverNowMs - Date.now();
      scriptsVersion = data.scriptsVersion;
      scriptOverrides = data.scripts.items || {};
      el.syncStatusText.textContent = `☁️ Đã đồng bộ tức thời (${actorName})`;
      renderCurrentSlide(false);
      renderSidebar();
    }
  } catch (err) {
    el.syncStatusText.textContent = "⚠️ Mất kết nối mạng tạm thời — sẽ thử lại";
    console.error("save_script failed:", err);
  }
}

function scheduleAutoSave() {
  el.syncStatusText.textContent = "✍️ Đang gõ... (tự động lưu sau 0.45s)";
  if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    pushScriptEditNow();
  }, 450);
}

async function restoreDefaultSlideScript() {
  if (!visibleSlides.length) return;
  const curSlide = visibleSlides[idx];
  delete scriptOverrides[curSlide.key];
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reset_script",
        room: ROOM_ID,
        clientId: profile.clientId,
        actorName: profile.actorName || "Thành viên",
        slideKey: curSlide.key
      })
    });
    const data = await res.json();
    if (data.ok && data.scripts) {
      scriptsVersion = data.scriptsVersion;
      scriptOverrides = data.scripts.items || {};
    }
  } catch (err) {
    console.error("reset_script failed:", err);
  }
  const d = getEffectiveSlideData(curSlide);
  el.editHookInput.value = d.hook;
  el.editDurInput.value = String(d.dur);
  el.editSpeechArea.value = d.speech;
  renderAll(false);
}

// ============================================================================
// 7. Navigation & Timer Actions (Dual Mode: Solo Local/Cookie vs Vercel Live)
// ============================================================================
async function pushLiveUpdate(payload) {
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_live",
        room: ROOM_ID,
        clientId: profile.clientId,
        actorName: profile.actorName || "Thành viên",
        ...payload
      })
    });
    const data = await res.json();
    if (data.ok && data.live) {
      if (data.serverNowMs) clockOffsetMs = data.serverNowMs - Date.now();
      liveVersion = data.liveVersion;
      applyLiveStateFromServer(data.live);
    }
  } catch (err) {
    console.error("update_live failed:", err);
  }
}

function applyLiveStateFromServer(nextLive) {
  const prevSlideKey = visibleSlides[idx]?.key;
  const prevFilter = liveState.deckFilter;
  liveState = nextLive;

  if (coPresentMode) {
    if (liveState.deckFilter && liveState.deckFilter !== prevFilter) {
      rebuildVisibleSlides(liveState.slideKey);
    } else if (liveState.slideKey) {
      const targetIdx = visibleSlides.findIndex((s) => s.key === liveState.slideKey);
      if (targetIdx >= 0) idx = targetIdx;
    }
    const slideChanged = visibleSlides[idx]?.key !== prevSlideKey;
    if (isEditing && slideChanged) closeEditor();
    renderAll(slideChanged);
    const rows = el.timingList.querySelectorAll(".t-row");
    if (rows[idx]) rows[idx].scrollIntoView({ block: "nearest" });

    if (liveState.actorName && liveState.lastAction) {
      el.liveActivityText.textContent = `⚡ ${liveState.actorName}: ${liveState.lastAction}`;
    }
  }
}

function jumpToSlideIndex(nextIdx) {
  if (!visibleSlides.length) return;
  const bounded = Math.max(0, Math.min(visibleSlides.length - 1, nextIdx));
  if (bounded === idx && !coPresentMode) return;
  if (isEditing) closeEditor();

  const nextSlide = visibleSlides[bounded];

  if (!coPresentMode) {
    idx = bounded;
    solo.slideKey = nextSlide.key;
    saveSoloState({ ...solo, actualMs: soloActualMs });
    renderAll(true);
    const rows = el.timingList.querySelectorAll(".t-row");
    if (rows[idx]) rows[idx].scrollIntoView({ block: "nearest" });
  } else {
    // Optimistic UI move + immediate Vercel broadcast
    idx = bounded;
    renderCurrentSlide(true);
    renderSidebar();
    pushLiveUpdate({
      slideKey: nextSlide.key,
      slideIdx: bounded,
      deckFilter: el.deckFilterSelect.value,
      label: `Chuyển tới Slide ${String(bounded + 1).padStart(2, "0")}`
    });
  }
}

function toggleTimer() {
  if (!visibleSlides.length) return;
  const curSlide = visibleSlides[idx];

  if (!coPresentMode) {
    soloRunning = !soloRunning;
    if (soloRunning) soloLastFrameMs = performance.now();
    saveSoloState({ ...solo, slideKey: curSlide.key, actualMs: soloActualMs });
    renderModeBadge();
  } else {
    const nextRun = !liveState.running;
    pushLiveUpdate({
      slideKey: curSlide.key,
      slideIdx: idx,
      running: nextRun,
      label: nextRun
        ? `▶ Bắt đầu bấm giờ tại Slide ${String(idx + 1).padStart(2, "0")}`
        : `⏸ Tạm dừng tại Slide ${String(idx + 1).padStart(2, "0")}`
    });
  }
}

function resetCurrentSlideTimer() {
  if (!visibleSlides.length) return;
  const curSlide = visibleSlides[idx];
  if (!coPresentMode) {
    soloActualMs[curSlide.key] = 0;
    saveSoloState({ ...solo, actualMs: soloActualMs });
    updateTimersUI();
    renderSidebar();
  } else {
    pushLiveUpdate({
      op: "reset_slide",
      slideKey: curSlide.key,
      slideIdx: idx,
      label: `↺ Đặt lại giờ Slide ${String(idx + 1).padStart(2, "0")}`
    });
  }
}

function resetAllTimers() {
  if (!visibleSlides.length) return;
  if (isEditing) closeEditor();
  if (!coPresentMode) {
    soloRunning = false;
    soloActualMs = {};
    idx = 0;
    solo.slideKey = visibleSlides[0].key;
    saveSoloState({ ...solo, actualMs: soloActualMs });
    renderAll(true);
  } else {
    pushLiveUpdate({
      op: "reset_all",
      firstSlideKey: visibleSlides[0].key,
      running: false,
      label: "⟲ Đặt lại toàn bộ bài thuyết trình về Slide 01"
    });
  }
}

// Smooth 60 FPS Animation Loop for Both Solo & Live Epoch-Anchored Timers
let lastSoloCookiePersistMs = 0;
function animationTick(nowPerf) {
  if (!coPresentMode && soloRunning && visibleSlides[idx]) {
    const dt = Math.max(0, nowPerf - soloLastFrameMs);
    soloLastFrameMs = nowPerf;
    const key = visibleSlides[idx].key;
    soloActualMs[key] = (soloActualMs[key] || 0) + dt;
    updateTimersUI();
    if (nowPerf - lastSoloCookiePersistMs > 2000) {
      lastSoloCookiePersistMs = nowPerf;
      saveSoloState({ ...solo, slideKey: key, actualMs: soloActualMs });
    }
  } else if (coPresentMode && liveState.running) {
    updateTimersUI();
  }
  requestAnimationFrame(animationTick);
}

// ============================================================================
// 8. Continuous Background Polling (~900ms) for Real-Time Sync
// ============================================================================
let pollInFlight = false;
async function pollServerSync(forceFull = false) {
  if (pollInFlight || document.hidden) return;
  pollInFlight = true;
  try {
    const sv = forceFull ? 0 : scriptsVersion;
    const lv = forceFull ? 0 : liveVersion;
    const qs = new URLSearchParams({
      room: ROOM_ID,
      sv: String(sv),
      lv: String(lv),
      clientId: profile.clientId,
      name: profile.actorName || "Thành viên",
      coMode: coPresentMode ? "1" : "0"
    });
    const res = await fetch(`/api/sync?${qs.toString()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.ok) return;

    if (data.serverNowMs) {
      clockOffsetMs = data.serverNowMs - Date.now();
    }

    // Update online viewer presence
    if (Array.isArray(data.viewers)) {
      const totalV = data.viewers.length;
      const coV = data.viewers.filter((v) => v.coMode).length;
      const names = data.viewers.map((v) => v.name).join(", ");
      el.presenceBadge.textContent =
        coV > 0
          ? `🟢 ${totalV} đang xem (${coV} bật cùng nhau)`
          : `🟢 ${totalV} người đang mở web`;
      el.presenceBadge.title = `Đang trực tuyến: ${names} · Lưu trữ: ${data.storageBackend}`;
    }

    // 1. Apply remote script edits (ALWAYS active even in Solo mode!)
    if (data.scripts && data.scriptsVersion !== scriptsVersion) {
      const prevCurKey = visibleSlides[idx]?.key;
      const prevItemJson = JSON.stringify(scriptOverrides[prevCurKey] || {});
      scriptsVersion = data.scriptsVersion;
      scriptOverrides = data.scripts.items || {};
      const nextItem = scriptOverrides[prevCurKey];
      const nextItemJson = JSON.stringify(nextItem || {});

      if (prevItemJson !== nextItemJson && Date.now() - lastLocalSaveTs > 1200) {
        if (isEditing) {
          pendingRemoteItem = nextItem || null;
          el.conflictText.textContent = `⚡ ${
            data.scripts.lastEditor || "Người cùng xem"
          } vừa sửa lời đọc slide này.`;
          el.conflictBanner.style.display = "flex";
        } else {
          renderCurrentSlide(false);
          el.scriptPanel.classList.add("remote-flash");
          setTimeout(() => el.scriptPanel.classList.remove("remote-flash"), 900);
        }
      } else if (!isEditing) {
        renderCurrentSlide(false);
      }
      renderSidebar();
      updateTimersUI();
    }

    // 2. Apply remote slide & timer state (ONLY applied to UI when Co-Presentation mode is ON)
    if (data.live && data.liveVersion !== liveVersion) {
      liveVersion = data.liveVersion;
      applyLiveStateFromServer(data.live);
    }
  } catch (err) {
    el.presenceBadge.textContent = "🟡 Đang kết nối lại...";
  } finally {
    pollInFlight = false;
  }
}

// ============================================================================
// 9. Summary Report Modal
// ============================================================================
function openSummaryModal() {
  const totalPlanned = getTotalPlannedSec();
  const totAct =
    visibleSlides.reduce((acc, s) => acc + getActualMsForKey(s.key), 0) / 1000;
  const diff = totAct - totalPlanned;
  const diffStr = (diff >= 0 ? "+" : "") + diff.toFixed(1) + "s";

  const rows = visibleSlides
    .map((rawSlide, i) => {
      const d = getEffectiveSlideData(rawSlide);
      const a = getActualMsForKey(rawSlide.key) / 1000;
      const delta = a - d.dur;
      const dTxt = a > 0.1 ? (delta >= 0 ? "+" : "") + delta.toFixed(1) + "s" : "Chưa đọc";
      const color =
        a <= 0.1 ? "#64748B" : delta > 5 ? "#EF4444" : delta < -5 ? "#38BDF8" : "#10B981";
      return `<tr>
        <td><b>S${String(i + 1).padStart(2, "0")}</b></td>
        <td>${d.title}</td>
        <td>${d.dur}s</td>
        <td><b>${a > 0.1 ? a.toFixed(1) + "s" : "—"}</b></td>
        <td style="color:${color};font-weight:700;">${dTxt}</td>
      </tr>`;
    })
    .join("");

  el.summaryBody.innerHTML = `
    <div style="display:flex;gap:18px;flex-wrap:wrap;background:#1E293B;padding:12px 16px;border-radius:10px;">
      <div>Chế độ: <b>${coPresentMode ? "📡 Thuyết trình cùng nhau" : "👤 Tự luyện cá nhân"}</b></div>
      <div>Tổng mục tiêu: <b>${fmtMMSS(totalPlanned)} (${totalPlanned}s)</b></div>
      <div>Tổng thực tế: <b style="color:#FCD34D;">${fmtMMSS(totAct)} (${totAct.toFixed(1)}s)</b></div>
      <div>Chênh lệch: <b>${diffStr}</b></div>
      <div>So với trần 10 phút: <b style="color:${totAct <= 600 ? "#10B981" : "#EF4444"}">${
    totAct <= 600
      ? "An toàn (dư " + (600 - totAct).toFixed(0) + "s)"
      : "Vượt " + (totAct - 600).toFixed(0) + "s"
  }</b></div>
    </div>
    <table class="summary-table">
      <thead><tr><th>Slide</th><th>Tiêu đề</th><th>Mục tiêu</th><th>Thực tế</th><th>Lệch</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
  el.summaryModal.style.display = "flex";
}

// ============================================================================
// 10. Event Wiring & Bootstrapping
// ============================================================================
function wireEvents() {
  el.actorNameInput.value = profile.actorName || "";
  el.actorNameInput.addEventListener("change", () => {
    profile.actorName = el.actorNameInput.value.trim() || "Thành viên";
    saveProfile(profile);
    pollServerSync(false);
  });

  el.coModeToggle.addEventListener("change", async () => {
    // Pause solo timer cleanly when switching modes
    if (soloRunning) {
      soloRunning = false;
      saveSoloState({ ...solo, actualMs: soloActualMs });
    }
    coPresentMode = el.coModeToggle.checked;
    profile.coPresentMode = coPresentMode;
    saveProfile(profile);

    if (coPresentMode) {
      await pollServerSync(true);
      // If room was never initialized yet, seed it with current slide
      if (!liveState.updatedAt && visibleSlides[idx]) {
        await pushLiveUpdate({
          slideKey: visibleSlides[idx].key,
          slideIdx: idx,
          deckFilter: el.deckFilterSelect.value,
          running: false,
          label: "Bật chế độ thuyết trình cùng nhau"
        });
      } else {
        applyLiveStateFromServer(liveState);
      }
    } else {
      rebuildVisibleSlides(solo.slideKey);
      renderAll(true);
      pollServerSync(false);
    }
  });

  el.deckFilterSelect.addEventListener("change", () => {
    const nextFilter = el.deckFilterSelect.value;
    if (!coPresentMode) {
      solo.deckFilter = nextFilter;
      rebuildVisibleSlides();
      solo.slideKey = visibleSlides[idx]?.key || "sld_256";
      saveSoloState({ ...solo, actualMs: soloActualMs });
      renderAll(true);
    } else {
      liveState.deckFilter = nextFilter;
      rebuildVisibleSlides();
      const firstKey = visibleSlides[idx]?.key || "sld_256";
      renderAll(true);
      pushLiveUpdate({
        deckFilter: nextFilter,
        slideKey: firstKey,
        slideIdx: idx,
        label:
          nextFilter === "all"
            ? "Mở toàn bộ Slide kèm Phụ lục"
            : "Chuyển về 26 Slide trình bày chính"
      });
    }
  });

  el.prevSlideBtn.addEventListener("click", () => jumpToSlideIndex(idx - 1));
  el.nextSlideBtn.addEventListener("click", () => jumpToSlideIndex(idx + 1));
  el.toggleRunBtn.addEventListener("click", toggleTimer);
  el.resetSlideBtn.addEventListener("click", resetCurrentSlideTimer);
  el.resetAllBtn.addEventListener("click", resetAllTimers);
  el.reportBtn.addEventListener("click", openSummaryModal);
  el.closeModalBtn.addEventListener("click", () => (el.summaryModal.style.display = "none"));
  el.summaryModal.addEventListener("click", (e) => {
    if (e.target === el.summaryModal) el.summaryModal.style.display = "none";
  });

  el.timingList.addEventListener("click", (e) => {
    const row = e.target.closest(".t-row");
    if (!row) return;
    jumpToSlideIndex(parseInt(row.dataset.idx, 10));
  });

  // Font & cues
  const applyFont = (px) => {
    const clamped = Math.max(16, Math.min(38, parseInt(px, 10) || 23));
    document.documentElement.style.setProperty("--script-size", `${clamped}px`);
    el.fontSlider.value = String(clamped);
    profile.fontSize = clamped;
    saveProfile(profile);
  };
  applyFont(profile.fontSize || 23);
  el.fontSlider.addEventListener("input", (e) => applyFont(e.target.value));
  el.fontDecBtn.addEventListener("click", () => applyFont(parseInt(el.fontSlider.value, 10) - 2));
  el.fontIncBtn.addEventListener("click", () => applyFont(parseInt(el.fontSlider.value, 10) + 2));

  el.cueToggle.checked = profile.showCues !== false;
  el.scriptBody.classList.toggle("hide-cues", !el.cueToggle.checked);
  el.cueToggle.addEventListener("change", () => {
    profile.showCues = el.cueToggle.checked;
    el.scriptBody.classList.toggle("hide-cues", !profile.showCues);
    saveProfile(profile);
  });

  // Inline Editor events
  el.editToggleBtn.addEventListener("click", () => {
    if (isEditing) closeEditor();
    else openEditor();
  });
  el.scriptBody.addEventListener("dblclick", openEditor);
  el.doneEditBtn.addEventListener("click", closeEditor);
  el.restoreDefaultBtn.addEventListener("click", restoreDefaultSlideScript);

  el.editSpeechArea.addEventListener("input", scheduleAutoSave);
  el.editHookInput.addEventListener("input", scheduleAutoSave);
  el.editDurInput.addEventListener("input", scheduleAutoSave);

  el.editorBox.querySelectorAll("[data-cue]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cue = btn.getAttribute("data-cue");
      const ta = el.editSpeechArea;
      const start = ta.selectionStart ?? ta.value.length;
      const end = ta.selectionEnd ?? ta.value.length;
      ta.value = `${ta.value.slice(0, start)} ${cue} ${ta.value.slice(end)}`.replace(/ {2,}/g, " ");
      ta.focus();
      const pos = start + cue.length + 2;
      ta.setSelectionRange(pos, pos);
      scheduleAutoSave();
    });
  });

  el.applyRemoteBtn.addEventListener("click", () => {
    const curSlide = visibleSlides[idx];
    if (!curSlide) return;
    const d = getEffectiveSlideData(curSlide);
    el.editHookInput.value = d.hook;
    el.editDurInput.value = String(d.dur);
    el.editSpeechArea.value = d.speech;
    pendingRemoteItem = null;
    el.conflictBanner.style.display = "none";
  });

  // Global keyboard shortcuts (disabled when typing inside inputs/textarea)
  document.addEventListener("keydown", (e) => {
    const tag = e.target?.tagName;
    if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && isEditing) {
        e.preventDefault();
        closeEditor();
      } else if (e.key === "Escape" && isEditing) {
        e.preventDefault();
        closeEditor();
      }
      return;
    }
    if (e.code === "Space") {
      e.preventDefault();
      toggleTimer();
    } else if (e.key === "ArrowRight" || e.key === "PageDown") {
      e.preventDefault();
      jumpToSlideIndex(idx + 1);
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      e.preventDefault();
      jumpToSlideIndex(idx - 1);
    } else if (e.key === "+" || e.key === "=") {
      applyFont(parseInt(el.fontSlider.value, 10) + 2);
    } else if (e.key === "-") {
      applyFont(parseInt(el.fontSlider.value, 10) - 2);
    } else if (e.key === "Escape") {
      el.summaryModal.style.display = "none";
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) pollServerSync(false);
  });
}

function applyDeckObject(nextDeck, flashNotice = false) {
  const prevKey = visibleSlides[idx]?.key || null;
  deck = nextDeck;
  const srcLabel =
    deck.source && deck.source.startsWith("github:")
      ? `Git ${deck.source.replace("github:", "")}`
      : `mã ${deck.deckHash.slice(0, 6)}`;
  el.deckSourceTag.textContent = `📑 ${deck.pptxFileName} · ${deck.mainSlidesCount} chính + ${
    deck.totalSlides - deck.mainSlidesCount
  } phụ lục (${srcLabel}) 🔄`;
  el.deckSourceTag.title =
    "Nhấp để kiểm tra ngay bản slides.pptx mới nhất trên GitHub (tự động kiểm tra mỗi 30 giây)";
  el.deckFilterSelect.options[0].textContent = `Bài chính (${deck.mainSlidesCount} Slide)`;
  el.deckFilterSelect.options[1].textContent = `Toàn bộ PPTX (${deck.totalSlides} Slide)`;
  rebuildVisibleSlides(prevKey);
  renderAll(true);
  if (flashNotice) {
    el.syncStatusText.textContent = `🎉 Đã tự động cập nhật slide mới từ Git (${srcLabel})`;
  }
}

async function checkGitPptxUpdate(manual = false) {
  if (!deck) return;
  if (manual) {
    el.deckSourceTag.textContent = "🔄 Đang kiểm tra slides.pptx trên GitHub...";
  }
  try {
    const qs = new URLSearchParams({
      currentHash: deck.deckHash || "",
      force: manual ? "1" : "0"
    });
    const res = await fetch(`/api/deck?${qs.toString()}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    if (data.ok && data.hasNewerDeck && data.deck) {
      applyDeckObject(data.deck, true);
    } else if (manual) {
      applyDeckObject(deck, false);
    }
  } catch (err) {
    if (manual) applyDeckObject(deck, false);
    console.warn("Git PPTX check warning:", err);
  }
}

async function init() {
  wireEvents();
  el.deckSourceTag.addEventListener("click", () => checkGitPptxUpdate(true));

  const res = await fetch(`/deck.json?t=${Date.now()}`);
  const initialDeck = await res.json();

  forceStageScale = mountStageScaler(
    el.slideViewport,
    el.pptxStage,
    initialDeck.stageW,
    initialDeck.stageH
  );
  applyDeckObject(initialDeck, false);

  await pollServerSync(true);
  await checkGitPptxUpdate(false);
  setInterval(() => pollServerSync(false), 900);
  setInterval(() => {
    if (!document.hidden) checkGitPptxUpdate(false);
  }, 8000);
  requestAnimationFrame(animationTick);
}

init().catch((err) => {
  console.error("Failed to initialize rehearsal app:", err);
  el.deckSourceTag.textContent = `❌ Lỗi tải slides.pptx: ${err.message}`;
});
