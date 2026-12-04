// @module src/ui/transitModal.js
// 대중교통 경로 모달 · 예상 시간/택시
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { addMinsToTime, parseMinDiff } from "../utils/date.js";
import { saveState } from "../state/store.js";
import { escapeAttr, fmt } from "../utils/format.js";
import { autoAlertForItem, isBookingFreeTransit } from "../domain/bookingAlerts.js";
import { mapSearchUrl, updateTransitDirLink } from "../services/mapLinks.js";
import { krKindIcon } from "../services/places.js";
import { smartPlaceSearch } from "../services/kakaoMap.js";
import { renderSavedPlaceChips } from "./placeAutocomplete.js";



export function openTransitModal() {
  const dayObj = state.days.find(d => d.day === currentDay);
  const items = dayObj?.items || [];
  const sel = document.getElementById("tr-pos");
  sel.innerHTML = `<option value="0">1번째 (맨 위)에 넣기</option>` +
    items.map((it, idx) => `<option value="${idx + 1}">${idx + 2}번째 (${it.place} 다음)</option>`).join("");
  sel.value = String(items.length);
  document.getElementById("tr-code").value = "";
  document.getElementById("tr-from").value = "";
  document.getElementById("tr-to").value = "";
  document.getElementById("tr-dep").value = "10:00";
  document.getElementById("tr-arr").value = "";
  document.getElementById("tr-cost").value = "";
  document.getElementById("tr-search-results").innerHTML = "";
  document.getElementById("tr-est-box").innerHTML = "";
  trFromCoord = null; trToCoord = null; trRouteCache = null;
  renderSavedPlaceChips("tr-saved-from");
  renderSavedPlaceChips("tr-saved-to");
  try { updateTransitDirLink(); } catch (e) {}
  document.getElementById("transit-modal").classList.add("open");
}

export function closeTransitModal() { document.getElementById("transit-modal").classList.remove("open"); }

export async function searchTransitPlace(side) {
  trSearchSide = side;
  const q = document.getElementById(side === "from" ? "tr-from" : "tr-to").value.trim();
  if (!q) return alert("검색할 역·공항·장소명을 입력해 주세요.");
  const resEl = document.getElementById("tr-search-results");
  resEl.innerHTML = `<div style="font-size:12px;color:var(--muted);padding:4px;">'${q}' 검색 중...</div>`;
  try {
    const list = await smartPlaceSearch(q, { limit: 6 });
    if (!list.length) {
      resEl.innerHTML = `<div style="font-size:12px;color:var(--muted);padding:4px;">검색 결과가 없습니다.</div>`;
      return;
    }
    window._trResults = list;
    resEl.innerHTML = list.map((p, i) => `
          <div class="expense-item" style="padding:5px 4px;cursor:pointer;" onclick="pickTransitPlace(${i})">
            <div style="font-size:11.5px;"><strong>${krKindIcon(p.kind)} ${escapeAttr(p.name || q)}</strong> <span style="color:var(--muted);">${escapeAttr(p.sub || "")}</span></div>
            <span class="tag blue">선택</span>
          </div>
        `).join("");
  } catch {
    resEl.innerHTML = `<div style="font-size:12px;color:var(--danger);padding:4px;">검색 오류가 발생했습니다.</div>`;
  }
}

export function pickTransitPlace(i) {
  const p = (window._trResults || [])[i];
  if (!p) return;
  const coord = { lat: parseFloat(p.lat), lng: Number(p.lng != null ? p.lng : p.lon), name: p.name || "" };
  if (trSearchSide === "from") {
    trFromCoord = coord;
    if (coord.name) document.getElementById("tr-from").value = coord.name;
  } else {
    trToCoord = coord;
    if (coord.name) document.getElementById("tr-to").value = coord.name;
  }
  document.getElementById("tr-search-results").innerHTML = `<div style="font-size:12px;color:var(--success);padding:4px;">✓ ${trSearchSide === "from" ? "출발지" : "도착지"} 위치 선택됨</div>`;
  updateTransitDirLink();
  if (trFromCoord && trToCoord) calcTransitEstimate();
}

export function applyTransitText(txt) {
  const box = document.getElementById("tr-est-box");
  if (!txt || !txt.trim()) return;
  const mFare = txt.match(/([0-9][0-9,]{2,})\s*원/);
  const mTimeRange = txt.match(/(\d{1,2}:\d{2})\s*[~\-→]\s*(\d{1,2}:\d{2})/);
  const timesAll = [...txt.matchAll(/\b(\d{1,2}:\d{2})\b/g)].map(m => m[1]);
  const mKtx = txt.match(/\b((?:KTX|SRT|ITX)[\s\-]*\d{1,4})\b/i);
  const mAir = txt.match(/\b((?:KE|OZ|LJ|BX|7C|TW|ZE|RS)\s*\d{3,4})\b/i);
  const mRoute = txt.match(/([가-힣A-Za-z0-9]+(?:역|공항|터미널)?)\s*[→\-▶>]\s*([가-힣A-Za-z0-9]+(?:역|공항|터미널)?)/);
  const mSub = txt.match(/([1-9]호선|수인분당선|신분당선|공항철도|경의중앙선|동해선)/g);
  const mBus = txt.match(/(\d{2,4}번)/g);

  if (mKtx) {
    document.getElementById("tr-type").value = "KTX/SRT";
    document.getElementById("tr-code").value = mKtx[1].toUpperCase();
  } else if (mAir || /항공|김포|김해|인천공항|제주공항/.test(txt)) {
    document.getElementById("tr-type").value = "항공편";
    if (mAir) document.getElementById("tr-code").value = mAir[1].toUpperCase();
  } else if (/고속버스|시외버스|터미널/.test(txt)) {
    document.getElementById("tr-type").value = "시외/고속버스";
  } else if (mSub || mBus) {
    document.getElementById("tr-type").value = "대중교통";
    document.getElementById("tr-code").value = [...new Set(mSub || mBus)].join(" → ");
  }

  if (mRoute) {
    document.getElementById("tr-from").value = mRoute[1].trim();
    document.getElementById("tr-to").value = mRoute[2].trim();
  }
  if (mTimeRange) {
    document.getElementById("tr-dep").value = mTimeRange[1];
    document.getElementById("tr-arr").value = mTimeRange[2];
  } else if (timesAll.length >= 2) {
    document.getElementById("tr-dep").value = timesAll[0];
    document.getElementById("tr-arr").value = timesAll[1];
  }
  if (mFare) document.getElementById("tr-cost").value = mFare[1].replace(/,/g, "");
  box.textContent = "✓ 티켓·예약 정보에서 자동 채우기 완료! 내용 확인 후 추가하세요.";
}

export async function handleTransitCapture(file) {
  if (!file) return;
  const box = document.getElementById("tr-est-box");
  if (!window.Tesseract) { box.textContent = "OCR 라이브러리 로드 중입니다."; return; }
  box.textContent = "📷 티켓·길찾기 캡처 읽는 중...";
  try {
    const res = await window.Tesseract.recognize(file, "kor+eng", {
      logger: m => {
        if (m.status === "recognizing text") box.textContent = `📷 캡처 분석 중... ${Math.round((m.progress || 0) * 100)}%`;
      }
    });
    const txt = res?.data?.text || "";
    const pasteEl = document.getElementById("tr-paste-text");
    if (pasteEl) pasteEl.value = txt;
    applyTransitText(txt);
  } catch {
    box.textContent = "캡처 분석 중 오류가 발생했습니다.";
  }
}

document.getElementById("transit-modal")?.addEventListener("paste", (ev) => {
  const items = ev.clipboardData?.items || [];
  for (const it of items) {
    if (it.type.startsWith("image/")) {
      ev.preventDefault();
      handleTransitCapture(it.getAsFile());
      break;
    }
  }
});

export function isCurrentDayWeekend() {
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!dayObj?.date) return false;
  const d = new Date(dayObj.date + "T00:00:00");
  const dow = d.getDay();
  return dow === 0 || dow === 6;
}

export function predictTaxiForTime(depStr, baseDistM, baseDurS) {
  const m = String(depStr || "").match(/^(\d{1,2}):(\d{2})$/);
  const minsOfDay = m ? (Number(m[1]) * 60 + Number(m[2])) : 600;
  const weekend = isCurrentDayWeekend();
  let factor = 1.05, label = weekend ? "주말 평시" : "낮 평시", night = false;
  if (minsOfDay >= 1320 || minsOfDay < 240) {
    factor = 0.85; label = "심야(할증)"; night = true;
  } else if (!weekend && ((minsOfDay >= 450 && minsOfDay <= 570) || (minsOfDay >= 1050 && minsOfDay <= 1200))) {
    factor = 1.28; label = "출퇴근 혼잡";
  } else if (weekend && minsOfDay >= 780 && minsOfDay <= 1140) {
    factor = 1.12; label = "주말 나들이";
  }
  const mins = Math.max(2, Math.round((baseDurS / 60) * factor));
  const baseFare = 4800 + Math.max(0, baseDistM - 1600) / 131 * 100;
  const estFare = Math.round((baseFare * (night ? 1.2 : 1.0)) / 100) * 100;
  const arrStr = addMinsToTime(depStr, mins) || "11:00";
  return { dep: depStr, arr: arrStr, mins, fare: estFare, label };
}

export function applyTaxiPrediction(dep, arr, fare) {
  document.getElementById("tr-type").value = "택시";
  document.getElementById("tr-dep").value = dep;
  document.getElementById("tr-arr").value = arr;
  document.getElementById("tr-cost").value = String(fare);
  saveTransitItem();
}

export function renderTransitPredictions() {
  const box = document.getElementById("tr-est-box");
  if (!trRouteCache) return;
  const depVal = (document.getElementById("tr-dep").value.trim() || "10:00");
  const { distM, durS, km } = trRouteCache;
  const cur = predictTaxiForTime(depVal, distM, durS);
  if (/^\d{1,2}:\d{2}$/.test(depVal)) {
    document.getElementById("tr-arr").value = cur.arr;
    document.getElementById("tr-cost").value = String(cur.fare);
  }
  const weekend = isCurrentDayWeekend();
  const slots = (weekend ? [
    { icon: "🌅", tag: "오전", dep: "10:00" },
    { icon: "☀️", tag: "낮", dep: "14:00" },
    { icon: "🌆", tag: "저녁", dep: "19:00" },
    { icon: "🌙", tag: "심야", dep: "23:00" }
  ] : [
    { icon: "🌅", tag: "출근", dep: "08:30" },
    { icon: "☀️", tag: "낮", dep: "14:00" },
    { icon: "🌆", tag: "퇴근", dep: "18:30" },
    { icon: "🌙", tag: "심야", dep: "23:00" }
  ]).map(s => ({ ...s, ...predictTaxiForTime(s.dep, distM, durS) }));

  box.innerHTML = `
        <div style="background:#f0f9ff;border:1.5px solid #38bdf8;border-radius:10px;padding:8px 10px;margin-top:4px;">
          <div style="font-size:11px;font-weight:700;color:var(--ocean-dark);margin-bottom:6px;">
            🚕 도로 ${km.toFixed(1)}km (${weekend ? "주말 기준" : "평일 기준"}) · 누르면 바로 일정 추가!
          </div>
          <button type="button" class="btn btn-primary" style="width:100%;margin-bottom:6px;text-align:left;display:flex;justify-content:space-between;align-items:center;"
            onclick="applyTaxiPrediction('${cur.dep}','${cur.arr}',${cur.fare})">
            <span>⏱️ ${cur.dep} 출발 → ${cur.arr} 도착 (${cur.mins}분 · ${cur.label})</span>
            <strong>${fmt(cur.fare)} 추가 →</strong>
          </button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">
            ${slots.map(s => `
              <button type="button" class="btn btn-soft btn-sm" style="text-align:left;padding:6px 8px;line-height:1.3;"
                onclick="applyTaxiPrediction('${s.dep}','${s.arr}',${s.fare})">
                <div style="font-weight:800;">${s.icon} ${s.tag} ${s.dep}→${s.arr}</div>
                <div style="font-size:10.5px;color:var(--muted);">약 ${s.mins}분 · ${fmt(s.fare)}</div>
              </button>
            `).join("")}
          </div>
        </div>
      `;
}

export async function calcTransitEstimate() {
  const box = document.getElementById("tr-est-box");
  if (!trFromCoord || !trToCoord) {
    box.textContent = "먼저 '출발 검색'과 '도착 검색'으로 두 곳을 선택해 주세요.";
    return;
  }
  box.textContent = "도로 경로 및 시간대별 예측 계산 중...";
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${trFromCoord.lng},${trFromCoord.lat};${trToCoord.lng},${trToCoord.lat}?overview=false`;
    const r = await fetch(url);
    const data = await r.json();
    const route = data?.routes?.[0];
    if (!route) { box.textContent = "경로를 계산할 수 없습니다."; return; }
    trRouteCache = { distM: route.distance, durS: route.duration, km: route.distance / 1000 };
    renderTransitPredictions();
  } catch {
    box.textContent = "예상 경로 계산에 실패했습니다.";
  }
}

export function saveTransitItem() {
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!dayObj) return;
  const idx = Number(document.getElementById("tr-pos").value) || 0;
  const type = document.getElementById("tr-type").value;
  const code = document.getElementById("tr-code").value.trim();
  const fromPlace = document.getElementById("tr-from").value.trim();
  const toPlace = document.getElementById("tr-to").value.trim();
  const dep = document.getElementById("tr-dep").value.trim() || "10:00";
  const arr = document.getElementById("tr-arr").value.trim() || "11:00";
  const cost = Number(document.getElementById("tr-cost").value) || 0;
  if (!fromPlace || !toPlace) return alert("출발지와 도착지를 입력해 주세요.");

  const dur = parseMinDiff(dep, arr);
  const titleSuffix = code ? ` (${code})` : ` (${type})`;
  const bookingFree = isBookingFreeTransit(type);
  const newItem = {
    id: "tr-" + Date.now(),
    time: dep,
    place: `${fromPlace} → ${toPlace}${titleSuffix}`,
    fromPlace,
    toPlace,
    stay: `${dep}→${arr} (${dur}분)`,
    moveMode: code ? `${type} ${code}` : type,
    transitType: type,
    bookingFree,
    moveMin: dur,
    moveCost: cost,
    costTotal: cost,
    badges: bookingFree ? [type, "예매 불필요"] : [type],
    mapUrl: mapSearchUrl(toPlace),
    memo: `${dep} 출발 → ${arr} 도착`
  };
  if (trToCoord) { newItem.lat = trToCoord.lat; newItem.lng = trToCoord.lng; }
  dayObj.items.splice(Math.max(0, Math.min(idx, dayObj.items.length)), 0, newItem);
  // 지하철·시내버스·도보처럼 예매가 필요 없는 수단은 예매 오픈일 알림을 만들지 않는다
  if (!bookingFree) autoAlertForItem(dayObj, newItem);
  closeTransitModal();
  saveState();
}