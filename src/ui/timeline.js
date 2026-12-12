// @module src/ui/timeline.js
// 일정 탭 — 타임라인 렌더 · 편집/드래그 · 이동시간
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { canEdit, saveState } from "../state/store.js";
import { escapeAttr, escapeHtmlText, fmt, moveIconOf } from "../utils/format.js";
import { hydratePlacePhotos, photoRegionOfDay, photoSlotHtml, photoSubjectOf } from "../services/placePhoto.js";
import { itemMapUrl, itemRouteUrl } from "../services/mapLinks.js";
import { renderLodgingRecommendation } from "./lodging.js";
import { showAppToast } from "./modals.js";
import { isMemoItem, memoRowLabel, memoTitleOf, openMemoModal } from "./memo.js";
import { openPlaceModal } from "./placeModal.js";
import { betweenConnectorPlan, getBetweenRoute } from "./betweenRoutes.js";
import { openMenuModal } from "./menu.js";
import { renderDayMap } from "./dayMap.js";
import { renderHome } from "./home.js";
import { bookingTimelineItems, openBookingModal, renderBookings } from "./hotelCards.js";
import { coordsOfItem, refineBookingRoutes } from "./hotelSchedule.js";
import { placeBadgeHtml } from "./icons.js";



// 🔢 방문 번호 — 일정 배열 순서대로 1·2·3·4 (📝 메모는 번호를 받지 않아 지도 핀 번호가 밀리지 않는다)
export function dayItemNumbers(dayObj) {
  const nums = new Map();
  let n = 0;
  ((dayObj && dayObj.items) || []).forEach(it => {
    if (!it || isMemoItem(it)) return;
    n += 1;
    nums.set(String(it.id), n);
  });
  return nums;
}

// 카드 왼쪽 배지 — 방문 시간 대신 지도 핀과 같은 번호를 보여 준다
export function stopBadgeHtml(it, virtual, nums) {
  if (virtual) {
    const icon = it && (it.autoCard || it.pin || /🏨/.test(String(it.place || ""))) ? "🏨" : "🚆";
    return `<span class="tl-time tl-stop-num tl-bk-num" title="예약으로 자동으로 들어온 카드">${icon}</span>`;
  }
  const num = nums ? nums.get(String(it && it.id)) : null;
  if (!num) return `<span class="tl-time tl-stop-num tl-no-pin" title="순서 번호 없음">•</span>`;
  const hasPin = Boolean(coordsOfItem(it));
  return `<span class="tl-time tt-${tlTimeCat(it)} tl-stop-num${hasPin ? "" : " tl-no-pin"}" title="${hasPin ? `지도 ${num}번 핀` : `${num}번째 일정 · 지도 위치 없음`}">${num}</span>`;
}

// 보기·편집 모드 공통 카드 순서 — 일정은 배열 순서 그대로, 🏨🚆 예약 카드는 제자리에 끼운다
// · 기본: 숙소 출발(아침)은 그날 맨 처음, 숙소 복귀(밤)는 그날 맨 마지막
// · 편집 모드에서 카드를 끌어 옮긴 순서는 day.feedOrder(카드 id 순서)에 남기고 그 순서를 먼저 따른다
//   (예약 자동 카드는 id만 남기고 내용은 예약에서 그때그때 다시 만들므로 예약 연동은 그대로다)
export function viewDayFeed(dayObj, bkVirtuals) {
  const items = (dayObj && dayObj.items) || [];
  const virtuals = bkVirtuals || bookingTimelineItems(dayObj);
  const realEntries = items.map((it, idx) => ({ it, idx, virtual: false }));
  const virtualById = new Map(virtuals.map(v => [String(v.id), { it: v, idx: -1, virtual: true }]));
  const feed = [];
  const hasReal = (entry) => Boolean(entry) && feed.some(e => !e.virtual && e.it === entry.it);
  const hasVirtual = (entry) => Boolean(entry) && feed.some(e => e.virtual && e.it === entry.it);
  // ① 사용자가 편집 모드에서 정해 둔 순서
  const saved = Array.isArray(dayObj && dayObj.feedOrder) ? dayObj.feedOrder : null;
  if (saved && saved.length) {
    saved.forEach(id => {
      const key = String(id);
      const v = virtualById.get(key);
      if (v) { if (!hasVirtual(v)) feed.push(v); return; }
      const r = realEntries.find(e => String(e.it.id) === key);
      if (r && !hasReal(r)) feed.push(r);
    });
  }
  // ② 순서에 없던 일정(새로 추가한 일정)은 맨 마지막 '숙소 복귀' 카드 앞에 들어간다
  const restReal = realEntries.filter(e => !hasReal(e));
  if (restReal.length) {
    let pos = feed.findIndex(e => e.virtual && (e.it.pin === "last" || e.it.autoCard === "ret"));
    if (pos < 0) pos = feed.length;
    feed.splice(pos, 0, ...restReal);
  }
  // ③ 순서에 없던 예약 카드는 기본 자리 — 출발=맨 위, 복귀=맨 아래, 나머지는 앵커·시각
  const restVirtual = virtuals.filter(v => !hasVirtual(virtualById.get(String(v.id))));
  const firsts = restVirtual.filter(v => v.scheduled && v.pin === "first");
  if (firsts.length) feed.unshift(...firsts.slice().reverse().map(v => ({ it: v, idx: -1, virtual: true })));
  restVirtual.filter(v => v.scheduled && v.pin === "last").forEach(v => {
    feed.push({ it: v, idx: -1, virtual: true });
  });
  restVirtual.filter(v => v.scheduled && v.pin !== "first" && v.pin !== "last").forEach(v => {
    let pos = 0;
    if (v.anchorId && v.anchorId !== "__first") {
      const i = feed.findIndex(x => String(x.it.id) === String(v.anchorId));
      pos = i >= 0 ? i + 1 : feed.length;
    }
    feed.splice(pos, 0, { it: v, idx: -1, virtual: true });
  });
  restVirtual.filter(v => !v.scheduled).forEach(v => {
    let pos = feed.findIndex(x => String(x.it.time || "99:99").localeCompare(String(v.time || "99:99")) > 0);
    if (pos < 0) pos = feed.length;
    feed.splice(pos, 0, { it: v, idx: -1, virtual: true });
  });
  return feed;
}

// 보기 모드 메모 카드 — 📝 아이콘 바로 옆에서 글씨가 시작되고, 조작 버튼은 없다
// (순서 이동·수정·삭제는 모두 편집 모드의 tlEditRowHtml 메모 행에서 한다)
export function tlMemoCardHtml(it) {
  const title = memoTitleOf(it);
  const body = String(it.memo || "").trim();
  const copy = [
    title ? `<span class="tl-memo-title">${escapeHtmlText(title)}</span>` : "",
    body ? `<span class="tl-memo-text">${escapeHtmlText(body)}</span>`
         : (!title ? `<span class="tl-memo-text tl-memo-empty">빈 메모</span>` : "")
  ].join("");
  return `<div class="card tl-memo-card" data-card-id="${escapeAttr(it.id)}" data-memo-id="${escapeAttr(it.id)}">
        <div class="tl-memo-body">
          <span class="tl-memo-ico" aria-hidden="true">📝</span>
          <span class="tl-memo-copy">${copy}</span>
        </div>
      </div>`;
}

/* =====================================================================
   ⏱️ '이동' 카드의 이동 시간 — 카드가 접혀 있어도(더보기 전에도) 보이게
   · 일반 방문 장소 카드의 체류 시간은 쓰지 않는다 (사용자 요청으로 뺐다)
   · 추천 루트의 '노선 · 약 N분'이 moveMode에 들어 있어도 두 번 적지 않는다
   ===================================================================== */
export function isMoveCardItem(it) {
  if (!it) return false;
  return Boolean(String(it.fromPlace || "").trim() || String(it.toPlace || "").trim()
    || /→|↔|⇄/.test(String(it.place || "")));
}

// '1시간 20분' · '약 46분' → 분 (없으면 0)
export function moveMinutesFromText(txt) {
  const s = String(txt || "");
  if (!s) return 0;
  const h = s.match(/(\d+)\s*시간/);
  let total = h ? Number(h[1]) * 60 : 0;
  const rest = h ? s.slice(s.indexOf(h[0]) + h[0].length) : s;
  const m = rest.match(/(\d+)\s*분/);
  if (m) total += Number(m[1]);
  return total;
}

// 이동 시간(분) — 이동수단에 적힌 시간을 우선(추천 루트), 그다음 moveMin
export function moveCardMinutes(it) {
  if (!it) return 0;
  const modeTxt = `${it.moveMode || ""} ${it.transitType || ""}`;
  const fromMode = moveMinutesFromText(modeTxt);
  if (fromMode > 0) return fromMode;
  const n = Number(it.moveMin);
  if (Number.isFinite(n) && n > 0) return Math.round(n);
  return moveMinutesFromText(it.stay);
}

// 짧은 한 줄: '약 46분 · 지하철 2호선' (이동수단에 시간이 이미 있으면 한 번만)
export function moveEtaText(it) {
  if (!isMoveCardItem(it)) return "";
  const mins = moveCardMinutes(it);
  if (!mins) return "";
  const mode = String(it.moveMode || it.transitType || "").trim();
  const modeHasTime = /\d+\s*(분|시간)/.test(mode);
  return mode && !modeHasTime ? `약 ${mins}분 · ${mode}` : `약 ${mins}분`;
}

export function moveEtaHtml(it) {
  const text = moveEtaText(it);
  if (!text) return "";
  return `<div class="tl-eta">⏱️ 이동시간 ${escapeHtmlText(text)}</div>`;
}

/* 🚶 카드 이동 줄 — 실제로 이동한 카드에만 쓴다
   · 이동 카드(출발 → 도착)이거나 이동수단을 적은 경우만 '이동'이다
   · 일반 장소에 예전 코드가 넣던 더미(moveMode 없음 · moveMin 10 · moveCost 0)는
     줄 자체를 그리지 않는다 — '🚶 (10분 · ₩0)' 이 뜨지 않게
   · 0원은 괄호에 넣지 않는다 (이동수단만 적었으면 수단만, 시간·요금이 있으면 괄호로) */
export function moveLineHtml(it, opts) {
  if (!it) return "";
  const showCost = !(opts && opts.showCost === false);
  const mode = String(it.moveMode || "").trim();
  const min = Math.round(Number(it.moveMin) || 0);
  const cost = showCost ? Math.round(Number(it.moveCost) || 0) : 0;
  if (!mode && !(min > 0) && !(cost > 0)) return "";
  const detail = [];
  // 이동수단 글자에 이미 적힌 시간은 두 번 적지 않는다 ('수영로 · 약 46분 (46분 · ₩0)' 금지)
  if (min > 0 && !/\d+\s*(분|시간)/.test(mode)) detail.push(`${min}분`);
  if (cost > 0) detail.push(fmt(cost));
  const text = detail.length ? (mode ? `${mode} (${detail.join(" · ")})` : `(${detail.join(" · ")})`) : mode;
  return `<div class="tl-move">${moveIconOf(mode)} ${escapeHtmlText(text)}</div>`;
}

/* 📊 '총 이동'에 더할 분 — 실제 이동만 센다 (일반 장소의 더미 10분은 합계를 오염시키지 않게)
   · 이동 카드: 카드에 적힌 이동수단·체류의 실제 시간(약 75분)을 먼저 읽고, 없으면 moveMin
   · 일반 장소: 이동수단에 적힌 시간('도보 5분')을 먼저 읽고, 없으면 moveMin */
export function itemMoveMinutes(it) {
  if (!it || isMemoItem(it)) return 0;
  if (isMoveCardItem(it)) {
    const modeMin = moveMinutesFromText(`${it.moveMode || ""} ${it.transitType || ""}`);
    if (modeMin > 0) return modeMin;
    const n = Math.round(Number(it.moveMin) || 0);
    const stayMin = moveMinutesFromText(it.stay);
    // 옛 코드가 박아 둔 더미 10분은 카드에 적힌 실제 시간보다 우선하지 않는다
    if (n === 10 && stayMin > 0 && stayMin !== 10) return stayMin;
    if (n > 0) return n;
    return stayMin;
  }
  const mode = String(it.moveMode || "").trim();
  if (!mode) return 0;
  const fromMode = moveMinutesFromText(mode);
  if (fromMode > 0) return fromMode;
  const n = Math.round(Number(it.moveMin) || 0);
  return n > 0 ? n : 0;
}

/* ⏱️ 구간 길찾기 기록의 소요 시간(분) — minutes, 없으면 mode/summary 글자에서 */
export function betweenRouteRecordMinutes(rec) {
  if (!rec || typeof rec !== "object") return 0;
  const raw = rec.minutes != null ? rec.minutes : rec.timeMin;
  const n = Math.round(Number(raw) || 0);
  if (n > 0) return n;
  return moveMinutesFromText(rec.mode || rec.summary || "");
}

/* ⏱️ 하루치 이동 시간 — 그날 일정 카드의 실제 이동 + 지금 이어져 있는 구간 길찾기
   · 구간 길찾기가 있는 구간은 그 값을 쓰고 도착 카드의 moveMode/moveMin 과 겹쳐 세지 않는다
   · 이동 카드로 들어가는 구간은 카드가 가진 이동과 별개 구간이라 따로 더한다
   · 메모는 이동이 아니다 */
export function dayTravelMinutes(dayObj) {
  if (!dayObj || !Array.isArray(dayObj.items)) return 0;
  // 화면에 그려지는 순서 그대로 — 🏨🚆 예약 자동 카드도 한 칸으로 센다
  const list = viewDayFeed(dayObj, null).map(e => e.it).filter(it => it && !isMemoItem(it));
  let total = 0;
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    const prev = i > 0 ? list[i - 1] : null;
    const rec = prev ? getBetweenRoute(dayObj, prev.id, it.id) : null;
    const brMin = rec ? betweenRouteRecordMinutes(rec) : 0;
    // 🏨 예약 자동 카드의 이동 시간은 호텔↔첫·마지막 장소 추정치라, 구간 길찾기로 고른
    //    같은 구간과 두 번 세지 않게 저장된 구간만 센다
    if (it.virtual) { total += brMin; continue; }
    const moveCard = isMoveCardItem(it);
    if (brMin > 0 && !moveCard) {
      total += brMin;
      continue;
    }
    total += itemMoveMinutes(it);
    if (brMin > 0) total += brMin;
  }
  return total;
}

// 'Day 1 총 이동 1시간 15분' — 지금 보고 있는 일차 하루치
export function travelTimeBadgeText(dayObj) {
  const dayNum = dayObj && dayObj.day != null ? dayObj.day : currentDay;
  const totalMin = dayTravelMinutes(dayObj);
  const h = Math.floor(totalMin / 60), min = totalMin % 60;
  return `Day ${dayNum} 총 이동 ${h}시간 ${min}분`;
}

// 상단 배지 + PC 사이드바를 같은 문구로 맞춘다 (일차 탭을 바꿀 때마다 호출)
export function renderTravelTimeBadge() {
  const days = (state && state.days) || [];
  const dayObj = days.find(d => d && d.day === currentDay) || days[0] || null;
  const text = travelTimeBadgeText(dayObj);
  const badge = document.getElementById("hdr-travel-time");
  if (badge) badge.textContent = text;
  const pc = document.getElementById("pcs-sum-move");
  if (pc) pc.textContent = text;
  return text;
}

export function renderTimeline() {
  // ⏱️ 목록을 다시 그릴 때마다 그 일차의 총 이동도 같이 맞춘다 (일차 탭·홈 알약 전환 포함)
  try { renderTravelTimeBadge(); } catch (e) { console.warn("travel badge", e); }
  // 드래그 중에 날씨·동기화 등으로 목록이 다시 그려지면, 손을 떼기 전의 순서가 통째로 사라진다.
  // 목록을 다시 그리기 전에 지금까지의 드래그를 먼저 마무리(확정)한다.
  if (tlDragState) { try { tlEditEnd(); } catch (e) { console.warn("drag end before render", e); } }
  const destShort = String(state.meta?.destination || "부산").split(/[(\s]/)[0] || "부산";
  const mapTitleEl = document.getElementById("map-card-title");
  if (mapTitleEl) mapTitleEl.textContent = `오늘의 ${destShort} 동선 지도`;
  const climateCard = document.getElementById("weather-climate-card");
  if (climateCard) climateCard.style.display = destShort.includes("부산") ? "block" : "none";

  const tabsEl = document.getElementById("day-tabs");
  tabsEl.innerHTML = state.days.map(d =>
    `<button class="day-btn ${d.day === currentDay ? "active" : ""}" onclick="setDay(${d.day})">${d.label}</button>`
  ).join("");

  const dayObj = state.days.find(d => d.day === currentDay) || state.days[0];

  const n = Math.max(1, Number(state.meta.travelers) || 2);
  const listEl = document.getElementById("timeline-list");
  // 🏨🚆 예약 내역도 해당 일차 타임라인에 같이 보여 준다 (원본 데이터는 그대로 두고 표시만 연동)
  // · 숙소 예약은 '일정에도 등록하기'를 켜고 고른 순서(앵커) 자리에 끼우고,
  // · 교통편 예약은 기존처럼 출발 시각 순서대로 합친다.
  const editModeOn = Boolean(editMode);
  const bkVirtuals = bookingTimelineItems(dayObj);
  // 1·2·3·4 — 시간이 아니라 사용자가 정한 배열 순서가 화면 순서다 (편집 모드·보기 모드 모두)
  // 🏨🚆 예약 자동 카드도 같은 목록 안에 제자리로 들어간다 (편집 모드에서도 끌어서 옮길 수 있게)
  const feed = viewDayFeed(dayObj, bkVirtuals);
  // 🔢 방문 순서 = 지도 핀 번호. 메모·예약 카드는 번호를 받지 않는다 (핀 번호가 밀리지 않게)
  const stopNums = dayItemNumbers(dayObj);
  const cardEntries = feed.map(({ it, idx, virtual }) => {
    const entry = (html) => ({ html, it, virtual: Boolean(virtual) });
    if (editModeOn) return entry(virtual ? tlEditVirtualRowHtml(it) : tlEditRowHtml(it));
    if (isMemoItem(it)) return entry(tlMemoCardHtml(it));
    // 일출·일몰 시각은 카드 안 배지가 아니라 타임라인의 한 줄 마커로만 보여 준다
    const badges = (it.badges || []).filter(b => !/^\s*(일출|일몰)\s*\d{1,2}:\d{2}/.test(String(b))).map(b => {
      let cls = "tag";
      if (b.includes("휴무") || b.includes("필수")) cls += " warn";
      else if (b.includes("완료") || b.includes("영업") || b.includes("오픈")) cls += " blue";
      return `<span class="${cls}">${b}</span>`;
    }).join("");
    const per = Math.round((it.costTotal || 0) / n);
    const hasMenus = Array.isArray(it.menus);
    const picked = hasMenus ? it.menus.filter(m => m.qty > 0) : [];
    const pickedText = picked.length ? picked.map(m => `${m.name}×${m.qty}`).join(" · ") : "";
    // 🔗 예약 연동 카드도 일반 일정 카드와 같은 구성 — 금액·결제 정보는 경비 탭에서 본다
    const virtualActions = "";
    const photoRegion = photoRegionOfDay(dayObj);
    // 모든 카드에 대표 사진 1장 — 이동 카드는 목적지(toPlace) 사진
    const photoSlot = photoSlotHtml(photoSubjectOf(it) || it.place || "", photoRegion, "md", tlTimeCat(it));
    const isOpen = expandedTimelineCards.has(String(it.id));
    const actions = virtual
      ? virtualActions
      : `<div class="tl-extra-actions">
              ${canEdit() ? `<button class="btn btn-soft btn-sm" onclick="event.stopPropagation();openPlaceModal('${it.id}')">✏️ 수정</button>` : ""}
              ${hasMenus ? `<button class="btn btn-soft btn-sm" onclick="event.stopPropagation();openMenuModal('${it.id}')">🍽️ 메뉴 선택</button>` : ""}
              ${it.mapUrl ? `<a class="map-btn" href="${escapeAttr(itemMapUrl(it))}" target="_blank" onclick="event.stopPropagation()">🗺️ 지도</a>` : ""}
            </div>`;
    return entry(`
          <div class="card tl-collapsible${virtual ? " tl-virtual" : ""}${isOpen ? " tl-open" : ""}" data-card-id="${escapeAttr(it.id)}" onclick="toggleTimelineCard('${it.id}',event)">
            <div class="tl-body">
            <div class="tl-main">
            <div class="tl-head">
              ${stopBadgeHtml(it, virtual, stopNums)}
              <div class="tl-place">${virtual ? String(it.place || "").replace(/^🏨\s*/, "") : it.place}</div>
              ${(function () {
            const label = (it.badges || []).map(String).find(x => /점심|식후 카페|저녁/.test(x));
            if (!label) return "";
            const kind = /카페/.test(label) ? "cafe" : "food";
            const text = label.replace(/^[^가-힣A-Za-z0-9]+/, "").trim() || label;
            return `<span class="tl-meal ${kind}">${text}</span>`;
          })()}
              <span class="tl-type">${placeBadgeHtml(it, "sm")}</span>
              <span class="tl-fold-cue">${isOpen ? "접기 ▴" : "더 보기 ▾"}</span>
            </div>
            <div class="tl-memo">${it.memo || ""}</div>
            ${moveEtaHtml(it)}
            <div class="tl-extra">
            <div class="tl-badges">${badges}${hasMenus ? `<span class="tag blue">🍽️ 메뉴 선택</span>` : ""}</div>
            ${pickedText ? `<div style="font-size:12.5px;font-weight:700;color:var(--ocean-dark);background:var(--ocean-soft);padding:6px 9px;border-radius:8px;margin-bottom:6px;">🍴 ${pickedText} (${Number(it.costTotal) > 0 ? fmt(it.costTotal) : (picked.some(m => m.variablePrice || m.price == null) ? "가격 변동" : fmt(0))})</div>` : ""}
            ${!virtual && it.scheduled && it.routeSummary ? `<div style="font-size:11px;color:var(--muted);line-height:1.5;margin-top:2px;">🛣️ ${it.routeSummary}</div>` : ""}
            <div class="tl-meta">
              ${moveLineHtml(it, { showCost: !virtual })}
              ${virtual
            ? `<div style="display:flex;align-items:center;gap:6px;">${it.routeUrl ? `<a class="map-btn" href="${escapeAttr(itemRouteUrl(it))}" target="_blank" onclick="event.stopPropagation()">길찾기</a>` : ""}${it.mapUrl ? `<a class="map-btn" href="${escapeAttr(itemMapUrl(it))}" target="_blank" onclick="event.stopPropagation()">지도</a>` : ""}</div>`
            : `<div style="display:flex;align-items:center;gap:6px;">
                <span class="tl-cost">${fmt(it.costTotal || 0)} <span style="font-weight:500;color:var(--muted);">(1인 ${fmt(per)})</span></span>
              </div>`}
            </div>
            ${actions}
            </div>
            </div>
            ${photoSlot}
            </div>
          </div>
        `);
  });
  // 🌅 일출 · 🌇 일몰 줄은 일정 탭에서 더 이상 그리지 않는다 (날씨 탭에만 남아 있다)
  const blocks = [];
  if (editModeOn) blocks.push(`<div class="tl-edit-hint">≡ 를 드래그해 순서(1·2·3…)를 바꾸고, 📋 로 같은 일정을 복사하고, − 로 지울 수 있어요. 카드를 누르면 수정으로 들어가요. 일정 사이 ─── 🧭 길찾기 ─── 를 누르면 두 일정 사이 대중교통 루트를 골라 둘 수 있어요.</div>`);
  const betweenPlan = betweenConnectorPlan(dayObj, cardEntries, editModeOn);
  cardEntries.forEach((e, i) => {
    blocks.push(e.html);
    const between = betweenPlan.get(i);
    if (between) blocks.push(between);
  });
  listEl.innerHTML = blocks.join("");
  try { hydratePlacePhotos(listEl); } catch (e) { console.warn(e); }
  try { refineBookingRoutes(dayObj); } catch (e) { console.warn(e); }
  try { renderLodgingRecommendation(); } catch (e) { console.warn(e); }
  const addRow = document.getElementById("add-btns-row");
  if (addRow) addRow.style.display = editMode ? "flex" : "none";
  const emBtn = document.getElementById("edit-mode-btn");
  if (emBtn) {
    emBtn.textContent = editMode ? "✓ 편집 완료" : "✏️ 일정 편집";
    emBtn.className = editMode ? "btn btn-primary" : "btn btn-soft";
  }
  syncTimelineFootButtons();
  renderBookings();
}

export function toggleEditMode() {
  editMode = !editMode;
  renderTimeline();
}

/* 맨 아래 ⚙️ 설정 위 버튼들 — 상단 #edit-mode-btn·#add-btns-row 와 같은 상태를 본다
   · 보기 모드: ✏️ 일정 편집 하나
   · 편집 모드: ➕ 일정 추가 · ✅ 편집 완료 나란히 */
export function syncTimelineFootButtons() {
  const wrap = document.getElementById("tl-foot-edit-row");
  const addBtn = document.getElementById("tl-foot-add-btn");
  const editBtn = document.getElementById("tl-foot-edit-btn");
  const allowed = (typeof canEdit === "function") ? canEdit() : true;
  if (wrap) wrap.style.display = allowed ? "flex" : "none";
  if (addBtn) {
    addBtn.style.display = (allowed && editMode) ? "block" : "none";
    addBtn.textContent = "➕ 일정 추가";
    addBtn.className = "btn btn-soft btn-sm";
  }
  if (editBtn) {
    editBtn.textContent = editMode ? "✅ 편집 완료" : "✏️ 일정 편집";
    editBtn.className = editMode ? "btn btn-primary btn-sm" : "btn btn-soft btn-sm";
  }
}

/* =====================================================================
   ✏️ 일정 편집 — 컴팩트 행 [−] [카테고리·장소] [≡] + 마우스·터치 드래그 순서 변경
   ===================================================================== */
export const expandedTimelineCards = new Set();

export function toggleTimelineCard(id, ev) {
  const t = ev && ev.target;
  if (t && t.closest && t.closest("a,button,input,label,textarea,select")) return;
  const key = String(id);
  const card = (t && t.closest ? t.closest(".card.tl-collapsible") : null) || document.querySelector(`.card[data-card-id="${key}"]`);
  const open = !expandedTimelineCards.has(key);
  if (open) expandedTimelineCards.add(key); else expandedTimelineCards.delete(key);
  if (card) {
    card.classList.toggle("tl-open", open);
    const cue = card.querySelector(".tl-fold-cue");
    if (cue) cue.textContent = open ? "접기 ▴" : "더 보기 ▾";
  }
}

/* =====================================================================
   🎨 방문시간 배지 색상 분류 — 장소명·카테고리·태그로 6가지 묶음
   ===================================================================== */
export const TL_TIME_CAT_ORDER = ["transit", "sight", "shopping", "food", "cafe", "stay"];
export const TL_TIME_CAT_RULES = {
  transit: [
    [/ktx|srt|itx|무궁화|새마을|기차|열차|공항|터미널|지하철|전철|버스|정류장|승강장|대중교통|환승|페리|선착장|스카이캡슐|해변열차|모노레일|케이블카/i, 3],
    [/[가-힣]{2,}역(\s|$|\(|,|·|&)|역\s*(중앙|앞|뒤|출구|에서|까지)/, 2]
  ],
  sight: [
    [/전망대|박물관|미술관|전시|천문대|수족관|아쿠아리움|광안대교|타워|경복궁|궁\b|사찰|성당|해수욕장|해변|공원|오름|야경|관광|명소|랜드마크|유람선|크루즈/, 3]
  ],
  shopping: [
    [/쇼핑|아울렛|백화점|면세점|올리브영|다이소|마트|미미라인|더현대|상가|편의점|기념품/, 2]
  ],
  food: [
    [/음식점|식당|맛집|국밥|피자|떡볶이|분식|고기|횟집|술집|포차|치킨|냉면|밀면|갈비|삼겹|스시|초밥|파스타|버거|국수|칼국수|돈까스|돈가스|반점|한식|양식|일식|중식|뷔페|시장|광장시장|하이라오|이재모|이가네|본전돼지/, 3]
  ],
  cafe: [
    [/카페|커피|베이커리|브런치|스타벅스|어니언|이디야|투썸|메가커피|커피빈|폴바셋|블루보틀|테라스|찻집|디저트/, 3]
  ],
  stay: [
    [/호텔|숙소|리조트|펜션|게스트하우스|모텔|한옥스테이|민박/, 4],
    [/체크인|체크아웃/, 2]
  ]
};

export function tlTimeCat(item) {
  const it = item || {};
  // 1) 이동·교통 카드는 무조건 교통색 (출발지·도착지가 있거나 화살표 카드)
  if (String(it.fromPlace || "").trim() || String(it.toPlace || "").trim() || /→|↔|⇄/.test(String(it.place || ""))) return "transit";
  if (it.transitType) return "transit";

  const badges = (it.badges || []).map(String).join(" ");
  const place = String(it.place || "");
  const memo = String(it.memo || "");
  // 점수는 장소명으로만 매긴다(배지는 아래에서 '카테고리 태그'일 때만 사용)
  const name = place;

  // 2) 카테고리 태그를 사용자가 직접 불였다면 그걸 우선
  const tagged = [
    ["cafe", /☕|카페|커피/], ["food", /🍽️|음식점|식당|맛집|술집/],
    ["transit", /🚉|🚌|🚇|✈️|교통|이동/], ["sight", /📷|관광|명소|전시|박물관|전망대/],
    ["shopping", /🛍️|쇼핑/], ["stay", /🏨|숙소|숙박|호텔/]
  ].find(([, re]) => re.test(badges));
  if (tagged) return tagged[0];

  // 3) 장소명 키워드 점수 — 높은 점수, 동점이면 TL_TIME_CAT_ORDER 순
  const score = {};
  TL_TIME_CAT_ORDER.forEach(k => {
    (TL_TIME_CAT_RULES[k] || []).forEach(([re, w]) => { if (re.test(name)) score[k] = (score[k] || 0) + w; });
  });
  let best = "", bestScore = 0;
  TL_TIME_CAT_ORDER.forEach(k => { if ((score[k] || 0) > bestScore) { best = k; bestScore = score[k]; } });
  if (best) return best;

  // 4) 메모만 보고 판단 (장소명이 「워킹홀리데이」처럼 장르를 안 알려 줄 때)
  if (/카페|커피|베이커리|디저트/.test(memo)) return "cafe";
  if (/국밥|식당|맛집|피자|떡볶이|레스토랑|분식|고기|술/.test(memo)) return "food";
  if (/호텔|숙소|리조트|펜션|체크인/.test(memo)) return "stay";
  if (/전망|관광|명소|박물관|전시|해변|해수욕/.test(memo)) return "sight";
  return "etc";
}

export function tlTimeBadgeHtml(item) {
  const cat = tlTimeCat(item);
  return `<span class="tl-time tt-${cat}">${escapeHtmlText(item && item.time != null ? item.time : "")}</span>`;
}

export function tlItemCategory(it) {
  if (!it) return "일정";
  if (it.fromPlace || it.toPlace) return it.transitType ? `이동 · ${it.transitType}` : "이동";
  const b = (it.badges || []).map(String);
  const known = b.find(x => /음식점|카페|관광|명소|술집|쇼핑|숙소|교통|산책|자연|전시|휴양/.test(x));
  if (known) return known.replace(/^🔗\s*/, "");
  if (Array.isArray(it.menus)) return "음식점·카페";
  const txt = `${it.place || ""} ${it.memo || ""}`;
  if (/카페|커피|베이커리|디저트/.test(txt)) return "카페";
  if (/국밥|식당|맛집|피자|떡볶이|레스토랑|분식|고기|횟집|술/.test(txt)) return "음식점";
  if (/호텔|숙소|리조트|펜션|체크인/.test(txt)) return "숙소";
  if (/역|공항|터미널|KTX|SRT|버스|지하철/.test(txt)) return "교통";
  if (/해변|해수욕|공원|숲|산책|전망|관광|명소/.test(txt)) return "관광·명소";
  return "일정";
}

export function tlEditRowHtml(it) {
  if (isMemoItem(it)) {
    return `<div class="tl-edit-row tl-edit-memo" data-item-id="${escapeAttr(it.id)}">
        <button type="button" class="tl-edit-del" aria-label="삭제" onclick="event.stopPropagation();deleteItem('${escapeAttr(it.id)}')">−</button>
        <div class="tl-edit-card" onclick="event.stopPropagation();openMemoModal('${escapeAttr(it.id)}')">
          <div class="tl-edit-memo-line">
            <span class="tl-memo-ico" aria-hidden="true">📝</span>
            <span class="tl-edit-place">${escapeHtmlText(memoRowLabel(it))}</span>
          </div>
        </div>
        <button type="button" class="tl-edit-copy" aria-label="메모 복사" title="이 메모를 바로 아래에 복사" onclick="event.stopPropagation();duplicateTimelineItem('${escapeAttr(it.id)}')">📋</button>
        <div class="tl-edit-handle tl-drag-handle" data-drag-handle="1" title="드래그해서 순서 바꾸기" aria-label="드래그해서 순서 바꾸기">≡</div>
      </div>`;
  }
  const cat = tlItemCategory(it);
  const name = escapeHtmlText(it.place || "이름 없음");
  return `<div class="tl-edit-row" data-item-id="${escapeAttr(it.id)}">
        <button type="button" class="tl-edit-del" aria-label="삭제" onclick="event.stopPropagation();deleteItem('${escapeAttr(it.id)}')">−</button>
        <div class="tl-edit-card" onclick="event.stopPropagation();openPlaceModal('${escapeAttr(it.id)}')">
          <div class="tl-edit-cat">${escapeHtmlText(cat)}</div>
          <div class="tl-edit-place">${name}</div>
        </div>
        <button type="button" class="tl-edit-copy" aria-label="일정 복사" title="같은 곳을 한 번 더 들를 때 — 바로 아래에 복사" onclick="event.stopPropagation();duplicateTimelineItem('${escapeAttr(it.id)}')">📋</button>
        <div class="tl-edit-handle tl-drag-handle" data-drag-handle="1" title="드래그해서 순서 바꾸기" aria-label="드래그해서 순서 바꾸기">≡</div>
      </div>`;
}

// 🔗 예약으로 자동으로 들어온 카드(숙소 출발·복귀·교통편) — 편집 모드에서도 일반 일정처럼 ≡ 로 끌어 옮긴다
//    (내용은 예약에서 다시 만들어지므로 삭제·복사 버튼은 두지 않고, 카드를 누르면 예약 수정으로 간다)
export function tlEditVirtualRowHtml(it) {
  const kind = it.autoCard === "out" ? "숙소 출발" : it.autoCard === "ret" ? "숙소 복귀" : "교통편";
  return `<div class="tl-edit-row tl-edit-virtual" data-item-id="${escapeAttr(it.id)}" data-virtual-id="1">
        <div style="width:30px;flex:0 0 30px;"></div>
        <div class="tl-edit-card" onclick="event.stopPropagation();openBookingModal('${escapeAttr(it.bookingId)}')">
          <div class="tl-edit-cat">🔗 예약 · ${kind}</div>
          <div class="tl-edit-place">${escapeHtmlText(it.place || "예약")}</div>
        </div>
        <div class="tl-edit-virtual-tag" title="예약 내역에서 자동으로 들어온 카드">🔗</div>
        <div class="tl-edit-handle tl-drag-handle" data-drag-handle="1" title="드래그해서 순서 바꾸기" aria-label="드래그해서 순서 바꾸기">≡</div>
      </div>`;
}

/* =====================================================================
   ≡ 손잡이 드래그 — iOS Safari 터치 + 마우스 + 펜
   · touchstart / touchmove({passive:false} + preventDefault) / touchend
   · mousedown / mousemove / mouseup, 펜은 pointerdown·pointermove·pointerup
   · 누르는 순간(0ms) 카드가 흰 배경·그림자·scale(1.03)으로 떠올라 손끝을 따라오고,
     다른 카드는 transform 0.15s 로 자리를 비켜 준다.
   ===================================================================== */
// var: renderTimeline 등 초기 실행 중에도 안전하게 읽히도록(호이스팅)
export var tlDragState = null;
export var tlDragLastTouchAt = 0;

// 이벤트 대상에서 드래그 가능한 행을 찾는다 (🔗 예약 카드 손잡이는 제외)
export function tlEditHandleOf(target) {
  if (!target || typeof target.closest !== "function") return null;
  const handle = target.closest(".tl-edit-handle, .tl-drag-handle");
  if (!handle || handle.getAttribute("data-drag-handle") !== "1") return null;
  return handle.closest(".tl-edit-row[data-item-id]") || null;
}

export function tlEditBegin(row, x, y, source, touchId) {
  if (!row || tlDragState) return false;
  if (!editMode) return false;
  const rect = row.getBoundingClientRect();
  if (!rect || !rect.height) return false;
  const card = row.querySelector(".tl-edit-card");
  const ghost = document.createElement("div");
  ghost.className = "tl-drag-ghost";
  ghost.style.width = rect.width + "px";
  ghost.style.height = rect.height + "px";
  ghost.style.transform = `translate3d(${Math.round(rect.left)}px, ${Math.round(rect.top)}px, 0)`;
  const inner = document.createElement("div");
  inner.className = "tl-drag-ghost-in";
  inner.innerHTML = card ? card.innerHTML : "";
  ghost.appendChild(inner);
  document.body.appendChild(ghost);
  // 원래 행은 자리만 지키는 빈 칸이 되고, 순서 계산은 이 행의 DOM 위치로 한다
  row.classList.add("tl-drag-slot");
  document.body.classList.add("tl-dragging");
  tlDragState = {
    row, itemId: row.getAttribute("data-item-id"), ghost,
    startX: x, startY: y, curX: x, curY: y,
    left: rect.left, top: rect.top, height: rect.height,
    source: source || "touch", touchId: touchId == null ? null : touchId,
    raf: 0, moved: false
  };
  try { if (navigator.vibrate) navigator.vibrate(6); } catch (e) {}
  tlEditAttachMoveListeners(tlDragState.source);
  tlEditFollow(y, x);
  tlEditAutoScrollLoop();
  return true;
}

// 드래그하는 동안에만 이동/종료 리스너를 달아 둔다 (평소엔 페이지 스크롤을 막지 않게)
export function tlEditAttachMoveListeners(source) {
  if (source === "mouse") {
    document.addEventListener("mousemove", tlEditMouseMove);
    document.addEventListener("mouseup", tlEditMouseUp);
  } else if (source === "pen") {
    document.addEventListener("pointermove", tlEditPointerMove, { passive: false });
    document.addEventListener("pointerup", tlEditPointerUp);
    document.addEventListener("pointercancel", tlEditPointerUp);
  } else {
    document.addEventListener("touchmove", tlEditTouchMove, { passive: false });
    document.addEventListener("touchend", tlEditTouchEnd, { passive: false });
    document.addEventListener("touchcancel", tlEditTouchEnd, { passive: false });
  }
}

export function tlEditDetachMoveListeners(source) {
  if (source === "mouse") {
    document.removeEventListener("mousemove", tlEditMouseMove);
    document.removeEventListener("mouseup", tlEditMouseUp);
  } else if (source === "pen") {
    document.removeEventListener("pointermove", tlEditPointerMove);
    document.removeEventListener("pointerup", tlEditPointerUp);
    document.removeEventListener("pointercancel", tlEditPointerUp);
  } else {
    document.removeEventListener("touchmove", tlEditTouchMove);
    document.removeEventListener("touchend", tlEditTouchEnd);
    document.removeEventListener("touchcancel", tlEditTouchEnd);
  }
}

// 손가락/마우스를 따라 카드를 띄워 옮기고, 지나는 자리마다 순서를 다시 계산한다
export function tlEditFollow(y, x) {
  const st = tlDragState;
  if (!st) return;
  if (typeof x === "number" && !isNaN(x)) st.curX = x;
  st.curY = y;
  const dy = y - st.startY;
  if (Math.abs(dy) > 3 || Math.abs(st.curX - st.startX) > 3) st.moved = true;
  st.ghost.style.transform = `translate3d(${Math.round(st.left)}px, ${Math.round(st.top + dy)}px, 0)`;
  tlEditReorderAt(st.top + dy + st.height / 2);
}

export function tlEditReorderAt(centerY) {
  const st = tlDragState;
  if (!st) return;
  const list = document.getElementById("timeline-list");
  if (!list) return;
  const rows = [...list.querySelectorAll(".tl-edit-row[data-item-id]")];
  const others = rows.filter(r => r !== st.row);
  let refRow = null;
  for (const r of others) {
    const b = r.getBoundingClientRect();
    if (centerY < b.top + b.height / 2) { refRow = r; break; }
  }
  const want = others.slice();
  want.splice(refRow ? want.indexOf(refRow) : want.length, 0, st.row);
  if (want.every((r, i) => r === rows[i])) return;   // 이미 그 자리
  // FLIP: 다른 카드의 이전 위치를 재고 → 자리를 비켜 준 뒤 → 0.15s 로 되돌린다
  const before = new Map(others.map(r => [r, r.getBoundingClientRect().top]));
  if (refRow) {
    list.insertBefore(st.row, refRow);
  } else {
    const tail = [...list.querySelectorAll(".tl-edit-row")].find(r => r !== st.row && !r.hasAttribute("data-item-id"));
    if (tail) list.insertBefore(st.row, tail);
    else list.appendChild(st.row);
  }
  others.forEach(r => {
    const shift = before.get(r) - r.getBoundingClientRect().top;
    if (!shift) return;
    r.style.transition = "none";
    r.style.transform = `translateY(${shift}px)`;
    void r.offsetHeight;
    r.style.transition = "";
    r.style.transform = "";
  });
}

// 화면 가장자리로 끌면 자동 스크롤 (스크롤로 카드가 지나가도 순서를 다시 계산)
export function tlEditAutoScrollLoop() {
  const st = tlDragState;
  if (!st) return;
  const sc = document.scrollingElement || document.documentElement;
  const edge = 84;
  const vh = window.innerHeight || 800;
  let dv = 0;
  if (st.curY < edge) dv = -Math.min(20, Math.ceil((edge - st.curY) / 3));
  else if (st.curY > vh - edge) dv = Math.min(20, Math.ceil((st.curY - (vh - edge)) / 3));
  if (dv) {
    const prev = sc.scrollTop;
    sc.scrollTop = prev + dv;
    if (sc.scrollTop !== prev) tlEditFollow(st.curY, st.curX);
  }
  st.raf = requestAnimationFrame(tlEditAutoScrollLoop);
}

export function tlEditEnd() {
  const st = tlDragState;
  if (!st) return;
  tlDragState = null;
  tlEditDetachMoveListeners(st.source);
  if (st.raf) { try { cancelAnimationFrame(st.raf); } catch (e) {} }
  document.body.classList.remove("tl-dragging");
  const ghost = st.ghost;
  if (ghost) {
    ghost.style.transition = "opacity 120ms ease";
    ghost.style.opacity = "0";
    setTimeout(() => { try { ghost.remove(); } catch (e) {} }, 130);
  }
  try { st.row.classList.remove("tl-drag-slot"); } catch (e) {}
  [...document.querySelectorAll("#timeline-list .tl-edit-row")].forEach(r => {
    r.style.transition = "";
    r.style.transform = "";
  });
  const moved = st.moved;
  if (moved) commitTimelineEditOrder();   // 저장 · 시간표 재배정 · 지도 핀 번호 갱신
}

/* ---- 입력 경로별 시작/이동/종료 ---- */
export function tlEditTouchStart(ev) {
  if (!editMode || tlDragState) return;
  if (!ev.touches || ev.touches.length !== 1) return;
  const row = tlEditHandleOf(ev.target);
  if (!row) return;
  const t = ev.touches[0];
  if (ev.cancelable) ev.preventDefault();   // 스크롤·확대·롱프레스 콜아웃 차단
  tlDragLastTouchAt = Date.now();
  tlEditBegin(row, t.clientX, t.clientY, "touch", t.identifier);
}

export function tlEditDragTouch(ev) {
  const st = tlDragState;
  if (!st || st.source !== "touch") return null;
  const list = ev.touches || ev.changedTouches || [];
  for (let i = 0; i < list.length; i++) {
    if (list[i].identifier === st.touchId) return list[i];
  }
  return list[0] || null;
}

export function tlEditTouchMove(ev) {
  const st = tlDragState;
  if (!st || st.source !== "touch") return;
  if (ev.cancelable) ev.preventDefault();
  const t = tlEditDragTouch(ev);
  if (t) tlEditFollow(t.clientY, t.clientX);
}

export function tlEditTouchEnd() {
  const st = tlDragState;
  if (!st || st.source !== "touch") return;
  tlEditEnd();
}

export function tlEditMouseDown(ev) {
  if (!editMode || tlDragState) return;
  if (ev.button !== 0) return;
  if (Date.now() - tlDragLastTouchAt < 800) return;   // 터치 뒤 따라오는 합성 마우스 이벤트 무시
  const row = tlEditHandleOf(ev.target);
  if (!row) return;
  if (ev.cancelable) ev.preventDefault();
  tlEditBegin(row, ev.clientX, ev.clientY, "mouse", null);
}

export function tlEditMouseMove(ev) {
  const st = tlDragState;
  if (!st || st.source !== "mouse") return;
  if (ev.cancelable) ev.preventDefault();
  tlEditFollow(ev.clientY, ev.clientX);
}

export function tlEditMouseUp() {
  const st = tlDragState;
  if (!st || st.source !== "mouse") return;
  tlEditEnd();
}

// 애플펜슬 등 펜 입력
export function tlEditPointerDown(ev) {
  if (!ev || ev.pointerType !== "pen") return;
  if (!editMode || tlDragState) return;
  const row = tlEditHandleOf(ev.target);
  if (!row) return;
  if (ev.cancelable) ev.preventDefault();
  tlEditBegin(row, ev.clientX, ev.clientY, "pen", null);
}

export function tlEditPointerMove(ev) {
  const st = tlDragState;
  if (!st || st.source !== "pen") return;
  tlEditFollow(ev.clientY, ev.clientX);
}

export function tlEditPointerUp() {
  const st = tlDragState;
  if (!st || st.source !== "pen") return;
  tlEditEnd();
}

// 예전 이름(다른 곳에서 부를 수 있음) — 같은 시작 루틴
export function tlEditDragStart(ev) {
  const row = tlEditHandleOf(ev.target);
  if (!row) return;
  if (ev.cancelable) ev.preventDefault();
  tlEditBegin(row, ev.clientX || 0, ev.clientY || 0, "mouse", null);
}

(function tlBindDragEvents() {
  const host = document.getElementById("timeline-list") || document.body;
  host.addEventListener("touchstart", tlEditTouchStart, { passive: false });
  host.addEventListener("mousedown", tlEditMouseDown);
  host.addEventListener("pointerdown", tlEditPointerDown);
  document.addEventListener("dragstart", (e) => { if (tlDragState) e.preventDefault(); });
  document.addEventListener("contextmenu", (e) => { if (tlDragState) e.preventDefault(); });
  window.addEventListener("blur", () => { if (tlDragState) tlEditEnd(); });
})();

// 화면에 놓인 순서를 데이터에 확정한다
// · 일반 일정: dayObj.items 배열 순서(=1·2·3·4, 지도 핀 번호)만 바뀐다 — 카드의 시간 값은 그대로
// · 🏨🚆 예약 자동 카드: dayObj.feedOrder(카드 id 순서)에 자리를 남겨 다음에도 그 자리에 그린다
export function commitTimelineEditOrder() {
  const list = document.getElementById("timeline-list");
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!list || !dayObj) return;
  const rows = [...list.querySelectorAll(".tl-edit-row")].filter(r => r.getAttribute("data-item-id"));
  const allIds = rows.map(r => String(r.getAttribute("data-item-id")));
  const realIds = rows.filter(r => r.getAttribute("data-virtual-id") !== "1")
    .map(r => String(r.getAttribute("data-item-id")));
  const byId = new Map((dayObj.items || []).map(it => [String(it.id), it]));
  const ordered = realIds.map(id => byId.get(id)).filter(Boolean);
  let changed = false;
  if (ordered.length === dayObj.items.length && !ordered.every((it, i) => it === dayObj.items[i])) {
    dayObj.items = ordered;
    changed = true;
  }
  const prevOrder = Array.isArray(dayObj.feedOrder) ? dayObj.feedOrder.map(String) : [];
  if (allIds.length && allIds.join("|") !== prevOrder.join("|")) {
    dayObj.feedOrder = allIds;
    changed = true;
  }
  if (changed) saveState();
}

export function moveItem(idx, delta) {
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!dayObj) return;
  const target = idx + delta;
  if (target < 0 || target >= dayObj.items.length) return;
  const [moved] = dayObj.items.splice(idx, 1);
  dayObj.items.splice(target, 0, moved);
  saveState();
}

export function deleteItem(itemId) {
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!dayObj) return;
  const target = (dayObj.items || []).find(x => String(x.id) === String(itemId));
  if (!confirm(isMemoItem(target) ? "이 메모를 삭제할까요?" : "이 일정을 삭제할까요?")) return;
  dayObj.items = dayObj.items.filter(x => String(x.id) !== String(itemId));
  saveState();
}

// 다른 날·다른 일정과 겹치지 않는 새 id
export function nextTimelineItemId(prefix) {
  const taken = new Set();
  (state.days || []).forEach(d => (d.items || []).forEach(it => taken.add(String(it && it.id))));
  let id;
  do {
    id = `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  } while (taken.has(id));
  return id;
}

// 깊은 복사 — badges·menus·좌표·체류·경비·메모까지 그대로, id 만 새로
export function cloneTimelineItem(src) {
  let copy;
  try { copy = JSON.parse(JSON.stringify(src || {})); }
  catch (e) { copy = Object.assign({}, src); }
  copy.id = nextTimelineItemId(isMemoItem(src) ? "memo" : "d" + currentDay);
  return copy;
}

export function duplicateTimelineItem(itemId) {
  if (!canEdit()) return alert("읽기 전용 권한이라 일정을 복사할 수 없어요.");
  const dayObj = state.days.find(d => d.day === currentDay);
  if (!dayObj || !Array.isArray(dayObj.items)) return;
  if (tlDragState) { try { tlEditEnd(); } catch (e) { console.warn("drag end before duplicate", e); } }
  const idx = dayObj.items.findIndex(x => String(x.id) === String(itemId));
  if (idx < 0) return;
  const src = dayObj.items[idx];
  const copy = cloneTimelineItem(src);
  dayObj.items.splice(idx + 1, 0, copy);   // 원본 바로 아래
  editMode = true;                          // 복사한 자리에서 바로 ≡ 로 순서를 만질 수 있게
  saveState();
  if (isMemoItem(src)) {
    showAppToast("📋 메모를 바로 아래에 복사했어요 — 내용을 고쳐 쓰세요!");
  } else {
    const label = String(src.place || "").trim() || "일정";
    showAppToast(`📋 '${label}' 일정을 바로 아래에 복사했어요 — ≡ 로 순서를 바꾸거나 눌러서 고쳐 주세요!`);
  }
  highlightTimelineItem(copy.id);
  return copy;
}

// 복사한 행을 잠깐 빛나게 하고 화면 가운데로 데려온다
export function highlightTimelineItem(itemId) {
  // 바로 보이는 자리면 즉시 강조하고, 목록이 다시 그려진 뒤(90ms) 한 번 더 확인한다.
  // (타이머가 늦게 돌아도 복사한 행이 강조되지 않은 채 지나가지 않게)
  const apply = () => {
    try {
      const rows = [...document.querySelectorAll("#timeline-list [data-item-id], #timeline-list [data-card-id]")];
      const el = rows.find(r => (r.getAttribute("data-item-id") || r.getAttribute("data-card-id")) === String(itemId));
      if (!el) return;
      if (!el.classList.contains("tl-just-copied")) {
        el.classList.add("tl-just-copied");
        setTimeout(() => { try { el.classList.remove("tl-just-copied"); } catch (e) {} }, 1700);
      }
      try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { try { el.scrollIntoView(); } catch (e2) {} }
    } catch (e) { console.warn("highlight copied row", e); }
  };
  apply();
  setTimeout(apply, 90);
}

export function setDay(d) {
  currentDay = d;
  renderTravelTimeBadge();
  renderTimeline();
  renderDayMap();
  updateDayFloatBar();
  try { renderHome(); } catch (e) { console.warn(e); }
  // 해당 일차 상단으로 깔끔하게 이동
  try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch { window.scrollTo(0, 0); }
}

/* 일정 탭에서만 보이는 Day 1/2/3 플로팅 바 */
// 일정 탭 위쪽의 일차 탭이 화면 밖으로 사라졌을 때만 플로팅 바를 띄운다 (화면 가림 최소화)
export function syncDayFloatBarVisibility() {
  const bar = document.getElementById("day-float-bar");
  if (!bar) return;
  const timelineOn = document.getElementById("tab-timeline")?.classList.contains("active");
  const unlocked = document.body.classList.contains("unlocked");
  const pc = document.body.classList.contains("view-pc");
  const tabs = document.getElementById("day-tabs");
  const r = tabs && tabs.getBoundingClientRect ? tabs.getBoundingClientRect() : null;
  const scrolledAway = r ? r.bottom <= 4 : true;
  const show = Boolean(timelineOn && unlocked && !pc && scrolledAway && (state.days || []).length);
  bar.classList.toggle("show", show);
  document.body.classList.toggle("day-bar-on", show);
}
try {
  window.addEventListener("scroll", () => { try { syncDayFloatBarVisibility(); } catch (e) {} }, { passive: true });
} catch (e) {}

export function updateDayFloatBar() {
  const bar = document.getElementById("day-float-bar");
  const inner = document.getElementById("day-float-inner");
  if (!bar || !inner) return;
  const timelineOn = document.getElementById("tab-timeline")?.classList.contains("active");
  const unlocked = document.body.classList.contains("unlocked");
  const days = state.days || [];
  if (!timelineOn || !unlocked || !days.length) { bar.classList.remove("show"); document.body.classList.remove("day-bar-on"); return; }
  inner.innerHTML = days.map(d =>
    `<button class="day-float-btn ${d.day === currentDay ? "active" : ""}" title="${escapeAttr(d.label || "")}" onclick="setDay(${d.day})">Day ${d.day}</button>`
  ).join("");
  syncDayFloatBarVisibility();
  const act = inner.querySelector(".day-float-btn.active");
  if (act) {
    const target = Math.max(0, act.offsetLeft - (inner.clientWidth - act.offsetWidth) / 2);
    try { inner.scrollLeft = target; } catch {}
  }
}