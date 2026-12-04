// @module src/domain/tripChecks.js
// 여행 변수 체크(휴일·행사·좌표 등)
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { CC_BY_NAME, KR_FALLBACK_HOLIDAYS, PACKING_ETC_GROUP, SEASON_EVENTS } from "../config/constants.js";
import { isoDateLocal, mdInRange, tripDateList } from "../utils/date.js";
import { canEdit, saveState } from "../state/store.js";
import { escapeAttr, fmt, fmtStamp } from "../utils/format.js";
import { mapSearchUrl } from "../services/mapLinks.js";
import { appSyncStamp } from "../ui/bookingApps.js";
import { getPacking, normalizePackingGroup } from "./packing.js";



/* =====================================================================
   🎭 변수 체크 · 🎁 혜택 체크 (공휴일 API + 시즌/축제 캘린더 + 할인 DB)
   ===================================================================== */
export async function runSoftButton(btnId, label, work) {
  const btn = document.getElementById(btnId);
  if (!btn || btn.classList.contains("btn-updating")) return;
  const def = btn.dataset.defaultLabel || btn.textContent;
  btn.classList.add("btn-updating");
  btn.disabled = true;
  btn.innerHTML = `<span class="hours-spinner"></span>${label}`;
  try {
    await work();
  } catch (e) {
    console.error("button task", btnId, e);
    alert("처리 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.");
  } finally {
    btn.classList.remove("btn-updating");
    btn.disabled = false;
    btn.textContent = def;
  }
}

export function tripCountryCodes() {
  const meta = state.meta || {};
  if (meta.tripType !== "overseas") return ["KR"];
  const codes = [];
  const raw = String(meta.countryCode || meta.country || "");
  const hit = Object.keys(CC_BY_NAME).find(k => raw.includes(k));
  if (hit) codes.push(CC_BY_NAME[hit]);
  const up = raw.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(up) && !codes.includes(up)) codes.push(up);
  if (!codes.length) {
    const dest = String(meta.destination || "") + " " + String(meta.title || "");
    const h2 = Object.keys(CC_BY_NAME).find(k => dest.includes(k));
    if (h2) codes.push(CC_BY_NAME[h2]);
  }
  if (!codes.length) codes.push("KR");
  return codes;
}

export const holidayCache = {};
export async function fetchHolidays(cc, year) {
  const key = `${cc}-${year}`;
  if (Object.prototype.hasOwnProperty.call(holidayCache, key)) return holidayCache[key];
  try {
    const ac = new AbortController();
    const tid = setTimeout(() => ac.abort(), 7000);
    const r = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${cc}`, { signal: ac.signal });
    clearTimeout(tid);
    if (!r.ok) throw new Error("HTTP " + r.status);
    const arr = await r.json();
    holidayCache[key] = Array.isArray(arr) ? arr : [];
  } catch (e) {
    holidayCache[key] = null;
  }
  return holidayCache[key];
}

export let varFindings = [];
export let varCheckedAtLabel = "";
export let varSyncInfo = null;

// 최신 state.days · state.bookings · state.meta를 다시 읽어 변수(공휴일 API + 시즌 축제)를 스캔
export async function scanTripVariables() {
    const dates = tripDateList();
    if (!dates.length) return null;
    const bookingList = (state.bookings || []).filter(Boolean);
    const dayCount = (state.days || []).length;
    const bookingCount = bookingList.length;
    const years = [...new Set(dates.map(d => d.slice(0, 4)))];
    const codes = tripCountryCodes();
    let apiOk = 0, apiFail = 0;
    const holidays = [];
    for (const cc of codes) {
      for (const y of years) {
        const arr = await fetchHolidays(cc, y);
        if (arr === null) {
          apiFail++;
          if (cc === "KR" && KR_FALLBACK_HOLIDAYS[y]) {
            KR_FALLBACK_HOLIDAYS[y].forEach(s => {
              const [md, name] = [s.slice(0, 5), s.slice(6)];
              holidays.push({ date: `${y}-${md}`, localName: name, name, cc, fallback: true });
            });
          }
        } else {
          apiOk++;
          arr.forEach(h => holidays.push({ ...h, cc }));
        }
      }
    }

    const out = [];
    const seen = {};
    const push = (f) => { if (!seen[f.key]) { seen[f.key] = 1; out.push(f); } };
    const ccLabel = (cc) => codes.length > 1 || cc !== "KR" ? ` (${cc})` : "";
    // 예약 내역(state.bookings)에서 그 날짜에 잡힌 일정 — 공휴일·혼잡 안내에 같이 붙인다
    const bookingDayInfo = (iso) => bookingList
      .filter(b => [b.depDate, b.arrDate, b.inDate, b.outDate].filter(Boolean).includes(iso))
      .map(b => `${b.type === "hotel" ? "🏨" : "🚆"} ${String(b.name || b.mode || "예약").trim()}`);

    holidays.forEach(h => {
      const iso = String(h.date || "").slice(0, 10);
      if (!iso) return;
      if (!dates.includes(iso)) return;
      push({
        key: `hol-${h.cc}-${iso}`,
        kind: "crowd",
        near: false,
        days: [iso],
        title: `${h.localName || h.name}${ccLabel(h.cc)} 공휴일`,
        desc: `${iso}은(는) 공휴일이라 관광지·맛집 대기가 길고 일부 매장이 휴무해요. 교통도 평일보다 붐빕니다.`,
        tip: "오픈 직후 방문하고, 예약 가능한 곳은 미리 잡으세요. 휴무 공지를 확인." +
          (bookingDayInfo(iso).length ? ` 이 날 예약: ${bookingDayInfo(iso).join(", ")} — 평소보다 여유 있게 움직이세요.` : "")
      });
    });

    const destBlob = [state.meta?.destination, state.meta?.country, state.meta?.title,
      ...(state.days || []).map(d => d.area || d.subtitle || ""),
      ...bookingList.map(b => `${b.name || ""} ${b.from || ""} ${b.to || ""}`)].join(" ");
    SEASON_EVENTS.forEach(ev => {
      if (!codes.includes(ev.region)) return;
      if (ev.dest && !ev.dest.test(destBlob)) return;
      const hits = [];
      dates.forEach(iso => {
        const md = iso.slice(5);
        if (ev.yearDates) {
          const list = ev.yearDates[iso.slice(0, 4)] || [];
          if (list.length && md >= list[0] && md <= list[1]) hits.push(iso);
        } else if (ev.from && mdInRange(md, ev.from, ev.to)) {
          hits.push(iso);
        }
      });
      let near = false;
      if (!hits.length) {
        // 여행 직후 5일 내 시작하는 축제인지 확인
        for (let k = 1; k <= 5; k++) {
          const d = new Date(dates[dates.length - 1] + "T00:00:00");
          d.setDate(d.getDate() + k);
          const md = isoDateLocal(d).slice(5);
          if (ev.yearDates) {
            const list = ev.yearDates[String(d.getFullYear())] || [];
            if (list.length && md === list[0]) { near = true; break; }
          } else if (ev.from && md === ev.from) { near = true; break; }
        }
      }
      if (!hits.length && !near) return;
      push({
        key: ev.id,
        kind: ev.type,
        near,
        days: hits,
        title: ev.title,
        desc: ev.desc,
        tip: ev.tip,
        place: ev.title.split("(")[0].replace(/\s*·.*$/, "").trim(),
        suggestTime: ev.suggestTime,
        stay: ev.stay,
        cost: ev.cost,
        packing: ev.packing || []
      });
    });

    // 주말 혼잡 (토·일이 끼는 경우)
    const weekendDays = dates.filter(iso => [0, 6].includes(new Date(iso + "T00:00:00").getDay()));
    if (weekendDays.length) {
      push({
        key: "weekend-crowd", kind: "crowd", days: weekendDays,
        title: `주말 혼잡 (${weekendDays.map(d => d.slice(5).replace("-", "/")).join(", ")})`,
        desc: "주말에는 해변·맛집·해변열차 대기가 평일보다 길어요. 일요일 휴무 매장도 있어요.",
        tip: "인기 맛집은 오픈 직후 또는 15시 이후로 잡고, 원격대기(캐치테이블·테이블링)를 미리 걸어 두세요."
      });
    }

    out.sort((a, b) => (Number(a.near) - Number(b.near)) || (a.kind === b.kind ? 0 : a.kind === "festival" ? -1 : 1));
    const apiNote = apiFail && !apiOk
      ? `공휴일 API 응답 없음 — 내장 공휴일 표 사용`
      : `공휴일 ${codes.join("/")} ${years.join(", ")}년 · API ${apiOk}건 확인${apiFail ? ` (실패 ${apiFail})` : ""}`;
    return { dates, findings: out, apiNote, dayCount, bookingCount };
}

export function applyVarScan(res) {
  varFindings = res.findings;
  varSyncInfo = { at: new Date().toISOString(), count: res.findings.length, days: res.dayCount, bookings: res.bookingCount };
  varCheckedAtLabel = fmtStamp(varSyncInfo.at);
}

export function flashSyncBox(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("app-sync-flash");
  setTimeout(() => el.classList.remove("app-sync-flash"), 1000);
}

export async function checkTripVariables() {
  return runSoftButton("btn-var-check", "확인 중...", async () => {
    const res = await scanTripVariables();
    if (!res) return alert("여행 날짜가 없어서 변수를 확인할 수 없어요.");
    applyVarScan(res);
    renderVarModal(res.apiNote, res.dates);
  });
}

// 모달 안 🔄 일정 동기화 — 지금 일정·예약으로 다시 스캔하고 상태 줄에 시각·건수 표시
export async function syncVarCheck() {
  const btn = document.getElementById("var-sync-btn");
  if (btn && btn.disabled) return;
  const def = (btn && btn.dataset.defaultLabel) || "🔄 일정 동기화";
  if (btn) { btn.disabled = true; btn.textContent = "⏳ 동기화 중"; }
  try {
    const res = await scanTripVariables();
    if (!res) { alert("여행 날짜가 없어서 변수를 동기화할 수 없어요. 일정에 날짜를 먼저 넣어 두세요."); return; }
    applyVarScan(res);
    renderVarModal(res.apiNote, res.dates);
    flashSyncBox("var-modal-list");
  } catch (e) {
    console.error("var sync", e);
    alert("변수 동기화 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.");
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = def; }
  }
}

export function renderVarModal(apiNote, dates) {
  const sum = document.getElementById("var-modal-summary");
  const list = document.getElementById("var-modal-list");
  const overlap = varFindings.filter(f => !f.near);
  const near = varFindings.filter(f => f.near);
  const fmtD = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
  const dest = String(state.meta?.destination || "").split("(")[0].trim();
  if (sum) {
    sum.innerHTML = `📅 ${fmtD(dates[0])}~${fmtD(dates[dates.length - 1])} · ${escapeAttr(dest)}<br>${escapeAttr(apiNote)}` +
      (varSyncInfo ? `<br><span class="vc-sync-line">🔄 일정 동기화 ${appSyncStamp(varSyncInfo.at)} · 변수 ${varSyncInfo.count}건 · 일정 ${varSyncInfo.days}일·예약 ${varSyncInfo.bookings}건 기준</span>` : (varCheckedAtLabel ? `<br><span style="font-size:10.5px;">체크 시각 ${varCheckedAtLabel}</span>` : ""));
  }
  if (!list) return;
  const dayOptions = (state.days || []).map(d => `<option value="${d.day}">${escapeAttr(d.label || d.day + "일차")}${d.date ? ` (${fmtD(d.date)})` : ""}</option>`).join("");
  const itemHtml = (f) => {
    const sid = f.key.replace(/[^a-zA-Z0-9_-]/g, "");
    const badge = f.kind === "festival"
      ? `<span class="tag blue">🎉 즐길 만한 축제</span>`
      : `<span class="tag warn">🚨 혼잡·휴무 주의</span>`;
    const dayLine = f.days && f.days.length ? `<span class="tag">${f.days.map(fmtD).join(" · ")}</span>` : `<span class="tag">여행 직후 참고</span>`;
    const canAdd = f.kind === "festival" && !f.near && f.place;
    return `<div class="vc-item">
          <div class="vc-head"><div class="vc-title">${escapeAttr(f.title)}</div></div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;">${badge}${dayLine}</div>
          <div class="vc-desc">${escapeAttr(f.desc || "")}</div>
          <div class="vc-tip">💡 ${escapeAttr(f.tip || "")}</div>
          <div class="vc-actions">
            ${canAdd ? `<select class="vc-day-sel" id="vc-day-${sid}">${dayOptions}</select>` : ""}
            ${canAdd ? `<button class="btn btn-primary" onclick="addVariableToItinerary('${f.key}')">➕ 축제 일정에 추가</button>` : ""}
            <button class="btn btn-soft" onclick="applyCrowdMemo('${f.key}')">🔄 혼잡 우회 메모 반영</button>
          </div>
        </div>`;
  };
  const block = (arr, title) => arr.length ? `<div class="vc-sec">${title}</div>` + arr.map(itemHtml).join("") : "";
  const html = block(overlap, "🎯 여행 기간 중 변수") + block(near, "📎 여행 바로 앞뒤 참고") +
    (!overlap.length && !near.length ? `<div class="vc-empty">여행 기간에 잡히는 공휴일·축제 변수가 없어요. 좋은 뜻이에요!</div>` : "");
  list.innerHTML = html;
  document.getElementById("var-modal").classList.add("open");
}

export function closeVarModal() {
  const el = document.getElementById("var-modal");
  if (el) el.classList.remove("open");
}

export function addPackingNames(names) {
  if (!Array.isArray(names) || !names.length) return [];
  const p = getPacking();
  if (!Array.isArray(p.items)) p.items = [];
  const added = [];
  names.forEach(name => {
    if (p.items.some(i => i.name === name)) return;
    p.items.push({ id: "pk-" + Date.now().toString(36) + "-" + (++packingDraftSeq), name, qty: 1, group: normalizePackingGroup(name, PACKING_ETC_GROUP), checked: false });
    added.push(name);
  });
  return added;
}

export function addVariableToItinerary(key) {
  if (!canEdit()) return alert("읽기 전용 권한이라 일정을 수정할 수 없어요.");
  const f = varFindings.find(x => x.key === key);
  if (!f) return;
  const sid = key.replace(/[^a-zA-Z0-9_-]/g, "");
  const sel = document.getElementById("vc-day-" + sid);
  const dayNum = Number(sel?.value) || state.days[0].day;
  const day = state.days.find(d => d.day === dayNum) || state.days[0];
  if (!Array.isArray(day.items)) day.items = [];
  const place = f.place || f.title;
  if (day.items.some(it => String(it.place || "").includes(place))) {
    return alert(`이미 ${day.label || dayNum + "일차"}에 '${place}'가 들어 있어요.`);
  }
  const time = f.suggestTime || "19:30";
  const item = {
    id: "var-" + Date.now().toString(36),
    time,
    place,
    stay: f.stay || "체류 60분",
    moveMode: "일정에 맞춰 조정",
    moveMin: 0,
    moveCost: 0,
    costTotal: Number(f.cost) || 0,
    badges: ["🎉 축제", Number(f.cost) ? "유료 예상" : "무료"],
    mapUrl: mapSearchUrl(place),
    memo: f.tip || f.desc || ""
  };
  const idx = day.items.findIndex(x => String(x.time || "23:59") > time);
  if (idx < 0) day.items.push(item); else day.items.splice(idx, 0, item);
  const addedPacking = addPackingNames(f.packing || []);
  saveState();
  closeVarModal();
  const costLine = Number(f.cost) ? `\n• 경비 탭에 ${fmt(f.cost)} 자동 반영` : "\n• 무료 일정이라 경비 변동 없음";
  alert(`✅ '${place}' 일정에 추가 완료!\n• ${day.label || dayNum + "일차"} ${time}${costLine}` +
    (addedPacking.length ? `\n• 짐 목록에 ${addedPacking.join(", ")} 추가` : "\n• 짐 목록은 이미 준비돼 있어요"));
}

export function applyCrowdMemo(key) {
  if (!canEdit()) return alert("읽기 전용 권한이라 일정을 수정할 수 없어요.");
  const f = varFindings.find(x => x.key === key);
  if (!f) return;
  const sel = document.getElementById("vc-day-" + key.replace(/[^a-zA-Z0-9_-]/g, ""));
  let days = (f.days || []).map(iso => state.days.find(d => d.date === iso)).filter(Boolean);
  if (sel) {
    const picked = state.days.find(d => d.day === Number(sel.value));
    if (picked) days = [picked];
  }
  if (!days.length) days = [state.days[state.days.length - 1]];
  let touched = 0;
  days.forEach(day => {
    const items = day.items || [];
    const marks = items.filter(it => /⚡|스카이캡슐|해변열차|야경|전망대|피자|떡볶이|시장/.test(`${it.place} ${it.memo || ""}`));
    const targets = (marks.length ? marks : items).slice(0, 2);
    targets.forEach(it => {
      const memo = String(it.memo || "");
      if (memo.includes(f.title)) return;
      it.memo = (memo ? memo + " · " : "") + `🎭 ${f.title} 대비: ${f.tip || ""}`;
      it.badges = it.badges || [];
      if (!it.badges.includes("🎭 혼잡 대비")) it.badges.push("🎭 혼잡 대비");
      touched++;
    });
  });
  if (!touched) return alert("이미 반영돼 있어요. 일정 메모를 확인해 보세요.");
  saveState();
  alert(`🔄 ${days.length}일치 일정 ${touched}개 항목에 혼잡 우회 메모를 넣었어요.`);
}