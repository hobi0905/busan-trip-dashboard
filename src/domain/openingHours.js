// @module src/domain/openingHours.js
// 영업시간 파싱/표시 · 공항 환복 · 식당 체크리스트 동기화
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { DINING_RE, WEEKDAY_CHARS } from "../config/constants.js";
import { CLIMATE_TABLE } from "../config/presets.js";
import { canEdit, inferItemExpenseCategory, saveState } from "../state/store.js";
import { fmtStamp } from "../utils/format.js";
import { isMemoItem } from "../ui/memo.js";
import { KNOWN_SPOT_META } from "../ui/roulette.js";
import { parseOsmClosedDay } from "./routeOptimizer.js";



/* =====================================================================
   공항 환복 체크 (한국 ↔ 현지 기온 차)
   ===================================================================== */
export function koreaSeasonal(month) {
  const t = CLIMATE_TABLE["서울"];
  const m = Math.max(0, Math.min(11, Number(month) || 0));
  return { min: t.tmin[m], max: t.tmax[m] };
}

export function airportOutfitInfo() {
  if (state.meta?.tripType !== "overseas") return null;
  const first = (state.weather || []).find(w => typeof w.maxTemp === "number");
  if (!first) return null;
  const dateStr = state.days?.[0]?.date || state.meta?.startDate;
  const md = dateStr ? new Date(dateStr + "T00:00:00") : new Date();
  const month = isNaN(md) ? new Date().getMonth() : md.getMonth();
  const k = koreaSeasonal(month);
  const destMax = Math.round(first.maxTemp);
  const destMin = Math.round(typeof first.minTemp === "number" ? first.minTemp : first.maxTemp);
  const gap = destMax - k.max;
  const coldToWarm = k.min <= 5 && destMax >= 18;
  const warmToCold = k.max >= 18 && destMax <= 10;
  if (gap < 8 && !coldToWarm && !warmToCold) return null;
  const direction = destMax >= k.max ? "한국(추움) ↔ 현지(따뜻/더움)" : "한국(따뜻) ↔ 현지(추움)";
  return {
    k, destMax, destMin, gap, direction,
    text: `🧥 공항 환복 체크: ${direction} — 기내용 얇은 옷·외투 보관 준비`
  };
}

export function ensureAirportOutfitAlert() {
  if (!Array.isArray(state.checklist)) state.checklist = [];
  const id = "airport-outfit-check";
  const idx = state.checklist.findIndex(c => c.id === id);
  const info = airportOutfitInfo();
  if (!info) {
    if (idx >= 0) state.checklist.splice(idx, 1);
    return;
  }
  const note = `한국(서울) ${info.k.min}~${info.k.max}°C · 현지 ${info.destMin}~${info.destMax}°C (최고기온 차 ${info.gap >= 0 ? "+" : ""}${info.gap}°C)`;
  if (idx >= 0) {
    const c = state.checklist[idx];
    c.text = info.text; c.note = note; c.urgent = true; c.group = "🧥 날씨·환복";
  } else {
    state.checklist.push({ id, text: info.text, note, done: false, urgent: true, group: "🧥 날씨·환복" });
  }
}

export function renderAirportAlert() {
  const info = airportOutfitInfo();
  const html = info
    ? `<div class="airport-alert"><div class="ttl">${info.text}</div><div class="body">한국(서울) ${info.k.min}~${info.k.max}°C · 현지 ${info.destMin}~${info.destMax}°C — 최고기온 ${info.gap >= 0 ? "+" : ""}${info.gap}°C 차이<br>공항에서 외투를 벗어 캐리어에 넣고, 기내·실내용 얇은 옷을 겉에 입고 타세요.</div></div>`
    : "";
  ["weather-alert-box", "chk-weather-box"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  });
}

export function diningSpotNames() {
  const keys = [];
  (state.days || []).forEach(day => (day.items || []).forEach(it => {
    if (!it.place || it.fromPlace || it.toPlace || isMemoItem(it)) return;
    if (/→|체크인|체크아웃|보관함|공항/.test(it.place)) return;
    const isDining = Array.isArray(it.menus) || DINING_RE.test(it.place);
    if (!isDining) return;
    const key = String(it.place).replace(/\(.*?\)/g, "").replace(/\s+/g, "").trim();
    if (key && !keys.includes(key)) keys.push(key);
  }));
  return keys;
}

export function syncDiningChecklist() {
  const n = diningSpotNames().length;
  if (!n) return;
  if (!Array.isArray(state.checklist)) state.checklist = [];
  const list = state.checklist;
  let item = list.find(c => /^맛집·카페 \d+곳 영업시간 재확인/.test(String(c.text || "")));
  if (!item) item = list.find(c => /영업시간 재확인/.test(String(c.text || "")) && /맛집|카페/.test(String(c.text || "")));
  const suffixMatch = String(item?.text || "").match(/\s*\(출발[^)]*\)/);
  const suffix = suffixMatch ? suffixMatch[0] : " (출발 3일 전)";
  if (item) {
    item.text = `맛집·카페 ${n}곳 영업시간 재확인${suffix}`;
    item.count = n;
  } else {
    list.push({ id: "c-dining-hours", text: `맛집·카페 ${n}곳 영업시간 재확인${suffix}`, done: false, count: n });
  }
}

export function hoursTargets() {
  const out = [];
  (state.days || []).forEach(day => (day.items || []).forEach(it => {
    if (!it.place || it.fromPlace || it.toPlace || isMemoItem(it)) return;
    if (/→|체크인|체크아웃|보관함/.test(it.place)) return;
    const cat = inferItemExpenseCategory(it);
    const dining = Array.isArray(it.menus) || DINING_RE.test(it.place);
    const attraction = cat === "관광" || /전망대|해수욕장|박물관|미술관|공원|사찰|시장|타워|해변|거리|마을/.test(it.place);
    if (!dining && !attraction) return;
    const name = String(it.place).replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
    if (!name) return;
    out.push({ it, name, key: name.replace(/\s+/g, ""), kind: dining ? "dining" : "spot" });
  }));
  return out;
}

export function shortenOpeningHours(oh) {
  if (!oh) return "";
  let s = String(oh).trim();
  if (/^24\/7$/.test(s)) return "24시간";
  const dm = { Mo: "월", Tu: "화", We: "수", Th: "목", Fr: "금", Sa: "토", Su: "일" };
  s = s.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su)\b/g, m => dm[m]);
  s = s.replace(/[월화수목금토일]\s*off/gi, "");
  s = s.replace(/([월화수목금토일])\s*-\s*([월화수목금토일])/g, "$1~$2");
  s = s.replace(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/g, "$1:$2~$3:$4");
  s = s.replace(/월~일/g, "매일");
  s = s.replace(/;\s*;/g, ";").replace(/^[\s;]+|[\s;]+$/g, "");
  return s.replace(/\s+/g, " ").slice(0, 42);
}
// "Su" · "일요일" · "매주 일요일 휴무" · "일" 을 모두 "일"로 정규화
export function normWeekday(v) {
  const raw = String(v == null ? "" : v).trim();
  if (!raw) return "";
  const en = {
    SU: "일", SUN: "일", SUNDAY: "일", MO: "월", MON: "월", MONDAY: "월",
    TU: "화", TUE: "화", TUESDAY: "화", WE: "수", WED: "수", WEDNESDAY: "수",
    TH: "목", THU: "목", THURSDAY: "목", FR: "금", FRI: "금", FRIDAY: "금",
    SA: "토", SAT: "토", SATURDAY: "토"
  };
  const up = raw.toUpperCase().replace(/[^A-Z]/g, "");
  if (en[up]) return en[up];
  const ko = raw.match(/([월화수목금토일])\s*요일/);
  if (ko) return ko[1];
  if (WEEKDAY_CHARS.includes(raw)) return raw;
  const anyKo = raw.match(/([월화수목금토일])/);
  return anyKo ? anyKo[1] : "";
}

export function isClosedBadge(b) {
  const s = String(b || "");
  if (/연중무휴/.test(s)) return false;
  if (/영업/.test(s) && !/휴무|휴궁|휴관/.test(s)) return false;
  return /휴무|휴궁|휴관/.test(s);
}

// 같은 휴무일이 메모에 두 번 이상 적히면 한 번만 남긴다
export function dedupeClosedText(text) {
  let s = String(text || "");
  if (!s) return s;
  const seen = new Set();
  s = s.replace(/(?:매주\s*)?([월화수목금토일])요일\s*(?:정기\s*)?(?:휴무|휴궁|휴관)(?:\s*주의)?/g, (m, d) => {
    if (seen.has(d)) return "";
    seen.add(d);
    return `${d}요일 휴무`;
  });
  s = s.replace(/(\s*·\s*){2,}/g, " · ");
  s = s.replace(/^[\s·]+|[\s·]+$/g, "");
  return s.replace(/\s{2,}/g, " ");
}

export function applyHoursToItem(it, info) {
  const oh = info.oh || "";
  const short = shortenOpeningHours(oh);
  const closedDay = normWeekday(info.closed || "");
  it.hoursCheckedAt = new Date().toISOString();
  it.hoursSource = info.source || "";
  // 새 정보가 없으면 기존 일정에 적힌 영업시간·휴무 배지를 지우지 않는다
  if (!short && !closedDay) return false;

  const nextBadges = [];
  const seenClosed = new Set();
  (it.badges || []).forEach(b => {
    if (/^🕒/.test(b)) return;
    if (/^\d{1,2}:\d{2}~\d{1,2}:\d{2}$/.test(b)) return;
    if (/요일\s*(영업|휴무)/.test(b)) return;
    if (/휴무\s*주의$/.test(b)) return;
    if (b === "연중무휴" || b === "휴무일 미확인" || b === "영업시간 확인 필요") return;
    if (isClosedBadge(b)) {
      const d = normWeekday(b);
      if (!d) return;                       // 요일을 못 읽는 휴무 배지는 새 정보로 대체
      if (closedDay && d === closedDay) return; // 같은 휴무일은 새 배지 하나로 통일
      if (seenClosed.has(d)) return;        // 같은 요일 중복 배지 제거
      seenClosed.add(d);
    }
    const key = String(b).replace(/\s+/g, "");
    if (nextBadges.some(x => String(x).replace(/\s+/g, "") === key)) return;
    nextBadges.push(b);
  });
  it.badges = nextBadges;
  if (closedDay) it.badges.unshift(`${closedDay}요일 휴무`);
  if (short) it.badges.unshift(`🕒 ${short}`);
  if (short) {
    const memo0 = String(it.memo || "");
    if (!memo0.includes(short)) it.memo = (memo0 ? memo0 + " · " : "") + `영업시간 ${short}`;
  }
  if (short && !closedDay) {
    const m0 = String(it.memo || "");
    if (!m0.includes("휴무일은 방문 전")) it.memo = (m0 ? m0 + " · " : "") + "휴무일은 방문 전 확인";
  }
  if (closedDay) {
    const m1 = String(it.memo || "");
    if (!new RegExp(`${closedDay}요일\\s*휴무`).test(m1)) {
      it.memo = (m1 ? m1 + " · " : "") + `${closedDay}요일 휴무`;
    }
    it.memo = dedupeClosedText(it.memo);
  }
  return true;
}

export async function nominatimHours(q, countryCode) {
  if (!q) return "";
  let url = `https://nominatim.openstreetmap.org/search?format=json&extratags=1&limit=1&addressdetails=0&q=${encodeURIComponent(q)}`;
  if (countryCode && /^[a-z]{2}$/.test(countryCode)) url += `&countrycodes=${countryCode}`;
  try {
    const ac = new AbortController();
    const tid = setTimeout(() => ac.abort(), 5000);
    const r = await fetch(url, { signal: ac.signal });
    clearTimeout(tid);
    if (!r.ok) return "";
    const arr = await r.json();
    return arr?.[0]?.extratags?.opening_hours || "";
  } catch {
    return "";
  }
}

export async function lookupOpeningHours(name, cityHint) {
  const clean = String(name).replace(/\(.*?\)/g, "").split(/[·,]/)[0].trim();
  const knownKey = Object.keys(KNOWN_SPOT_META).find(k => clean.includes(k));
  const known = knownKey ? KNOWN_SPOT_META[knownKey] : null;
  const out = { oh: "", closed: known?.closed || "", source: known ? "내부 DB" : "" };
  const cc = String(state.meta?.countryCode || "").toLowerCase();
  const latin = (clean.match(/[A-Za-z][A-Za-z'&.\- ]{2,}/) || [""])[0].trim();
  const tries = [];
  if (cityHint) tries.push(`${clean} ${cityHint}`);
  tries.push(clean);
  if (latin && latin.toLowerCase() !== clean.toLowerCase()) tries.push(latin);
  for (const q of tries) {
    const oh = await nominatimHours(q, cc);
    if (oh) {
      out.oh = oh;
      out.closed = parseOsmClosedDay(oh) || out.closed;
      out.source = "OSM";
      break;
    }
    await new Promise(res => setTimeout(res, 220));
  }
  return out;
}

export function setHoursButtonsState(running, progressTxt = "") {
  document.querySelectorAll(".hours-refresh-btn").forEach(btn => {
    const compact = btn.classList.contains("compact");
    if (running) {
      btn.classList.add("btn-updating");
      btn.disabled = true;
      const label = compact
        ? (progressTxt ? progressTxt.replace("업데이트 중", "확인") : "확인 중...")
        : (progressTxt || "업데이트 중...");
      btn.innerHTML = `<span class="hours-spinner"></span>${label}`;
    } else {
      btn.classList.remove("btn-updating");
      btn.disabled = false;
      btn.textContent = btn.dataset.defaultLabel || "🔄 영업시간 최신 정보로 업데이트";
    }
  });
}

export let hoursRefreshing = false;
export async function refreshBusinessHours() {
  if (hoursRefreshing) return;
  if (!canEdit()) return alert("읽기 전용 권한이라 영업시간을 수정할 수 없어요.");
  const targets = hoursTargets();
  if (!targets.length) return alert("영업시간을 확인할 맛집·카페·관광지가 일정에 없어요.");
  hoursRefreshing = true;
  setHoursButtonsState(true, "영업시간 확인 중...");
  let ok = 0, fail = 0;
  const updatedNames = [];
  try {
    const cityHint = String(state.meta?.destination || "").split(/[(\s]/)[0] || "";
    const uniq = [];
    targets.forEach(t => { if (!uniq.some(u => u.key === t.key)) uniq.push(t); });
    const capped = uniq.slice(0, 18);
    for (let i = 0; i < capped.length; i++) {
      const t = capped[i];
      setHoursButtonsState(true, `업데이트 중 (${i + 1}/${capped.length})`);
      const info = await lookupOpeningHours(t.name, cityHint);
      const related = targets.filter(x => x.key === t.key);
      const applied = related.filter(r => applyHoursToItem(r.it, info));
      if (applied.length) {
        ok++;
        applied.forEach(r => { if (!updatedNames.includes(r.it.place)) updatedNames.push(r.it.place); });
      } else {
        fail++;
      }
      await new Promise(res => setTimeout(res, 220));
    }
    state.meta.hoursUpdatedAt = new Date().toISOString();
    state.meta.hoursChecked = {
      ok, fail, total: capped.length,
      remaining: Math.max(0, uniq.length - capped.length),
      names: updatedNames.slice(0, 12)
    };
    saveState();
    const nameLine = updatedNames.length
      ? `• 반영된 곳 (${updatedNames.length}곳): ${updatedNames.slice(0, 8).join(", ")}${updatedNames.length > 8 ? ` 외 ${updatedNames.length - 8}곳` : ""}`
      : "• 반영된 곳: 없음 (기존 정보 유지)";
    alert(`✅ 영업시간 최신 정보 업데이트 완료!\n\n확인한 장소: ${capped.length}곳\n${nameLine}\n• 미등록(기존 유지): ${fail}곳`);
  } catch (e) {
    console.error("hours refresh", e);
    alert("영업시간을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
  } finally {
    hoursRefreshing = false;
    setHoursButtonsState(false);
    updateHoursLabels();
  }
}

export function updateHoursLabels() {
  const at = state.meta?.hoursUpdatedAt;
  const label = at ? `마지막 업데이트: ${fmtStamp(at)}` : "아직 업데이트 전";
  document.querySelectorAll(".hours-updated-label").forEach(el => { el.textContent = label; });
  const detail = document.getElementById("hours-detail-label");
  if (detail) {
    const d = diningSpotNames().length;
    const c = state.meta?.hoursChecked;
    const nm = (c && Array.isArray(c.names) && c.names.length) ? ` · 반영: ${c.names.slice(0, 4).join(", ")}${c.names.length > 4 ? " 외" : ""}` : "";
    detail.textContent = `맛집·카페 ${d}곳` +
      (c ? ` · 확인 ${c.total}곳 (정보 반영 ${c.ok} · 미확인 ${c.fail})` : "") + nm +
      " · OSM/내부 DB 기준이라 방문 전 전화 확인이 가장 정확해요.";
  }
}