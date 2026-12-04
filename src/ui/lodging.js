// @module src/ui/lodging.js
// 숙박 권역 추천
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { LODGING_AREAS } from "../config/constants.js";
import { canEdit } from "../state/store.js";
import { escapeAttr, escapeHtmlText } from "../utils/format.js";
import { haversineKm } from "../utils/geo.js";
import { isMemoItem } from "./memo.js";
import { openBookingModal } from "./hotelCards.js";
import { coordsOfItem, searchBookingHotelCoords } from "./hotelSchedule.js";



export function tripDestinationText() {
  const m = state?.meta || {};
  return `${m.destination || ""} ${m.title || ""} ${m.country || ""}`;
}

export function tripCityKey() {
  const text = tripDestinationText();
  const keys = Object.keys(LODGING_AREAS).concat(["춘천", "포항", "목포", "통영", "군산", "안동", "수원", "양양"]);
  return keys.find(k => text.includes(k)) || "";
}

export function tripGeoItems() {
  const out = [];
  (state.days || []).forEach(d => (d.items || []).forEach(it => {
    const c = coordsOfItem(it);
    if (c) out.push({ lat: c.lat, lng: c.lng, time: it.time || "", day: d.day, place: it.place || "" });
  }));
  return out;
}

export function lodgingAreaScores() {
  const city = tripCityKey();
  const areas = LODGING_AREAS[city] || [];
  const pts = tripGeoItems();
  if (!areas.length || pts.length < 2) return [];
  const mornings = [], nights = [];
  (state.days || []).forEach(d => {
    const list = (d.items || []).filter(it => !isMemoItem(it)).map(it => ({ it, c: coordsOfItem(it) })).filter(x => x.c);
    if (!list.length) return;
    // 배열 순서 = 동선 순서 (첫 일정 = 아침, 마지막 일정 = 밤)
    mornings.push(list[0].c);
    nights.push(list[list.length - 1].c);
  });
  const avgKm = (arr, a) => arr.length
    ? arr.reduce((s, p) => s + haversineKm(p.lat, p.lng, a.lat, a.lng), 0) / arr.length
    : null;
  return areas.map(a => {
    const all = avgKm(pts, a) || 0;
    const night = avgKm(nights, a);
    const morning = avgKm(mornings, a);
    let score = all * 0.55;
    if (night != null) score += night * 0.3;
    if (morning != null) score += morning * 0.15;
    if ((a.tags || []).includes("night")) score -= 0.35;   // 밤 동선이 좋은 권역 가점
    if ((a.tags || []).includes("transit")) score -= 0.15; // 환승·터미널 가점
    return { ...a, avgKm: all, nightKm: night, morningKm: morning, score };
  }).sort((x, y) => x.score - y.score);
}

export function recommendLodgingAreas(limit = 3) {
  return lodgingAreaScores().slice(0, limit);
}

export function renderLodgingRecommendation() {
  const box = document.getElementById("lodging-rec-box");
  if (!box) return;
  const hasHotel = (state.bookings || []).some(b => b && b.type === "hotel" && b.name);
  if (hasHotel) { box.innerHTML = ""; return; }
  const pts = tripGeoItems();
  if (pts.length < 2) { box.innerHTML = ""; return; }
  const top = recommendLodgingAreas(3);
  if (!top.length) { box.innerHTML = ""; return; }
  const city = tripCityKey() || "여행지";
  const kmTxt = (v) => v == null ? "-" : (v < 0.95 ? `${Math.round(v * 1000)}m` : `${v.toFixed(1)}km`);
  box.innerHTML = `
        <div class="card lodg-rec-card" style="border:1.5px solid var(--ocean-border);">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:2px;">
            <div style="font-weight:800;font-size:14.5px;color:var(--ocean-dark);">🏨 동선 맞춤 숙박 권역 추천 Top 3</div>
            <span class="tag blue" style="flex-shrink:0;">${escapeHtmlText(city)}</span>
          </div>
          <div style="font-size:11.5px;color:var(--muted);line-height:1.5;margin-bottom:6px;">
            숙소 예약이 없어서 지금 일정 ${pts.length}곳의 위치와 밤·아침 동선으로 계산했어요. 정확한 호텔명이 아니라 <b>묵기 좋은 역·권역</b>이에요.
          </div>
          ${top.map((a, i) => `
            <div class="lr-row">
              <div class="lr-rank">${i + 1}</div>
              <div style="flex:1;min-width:0;">
                <div class="lr-name">${escapeHtmlText(a.name)}</div>
                <div class="lr-why">${escapeHtmlText(a.why)}</div>
                <div class="lr-meta">평균 이동 ${kmTxt(a.avgKm)}${a.nightKm != null ? ` · 밤 동선 ${kmTxt(a.nightKm)}` : ""}${a.morningKm != null ? ` · 아침 ${kmTxt(a.morningKm)}` : ""}</div>
              </div>
              <button type="button" class="btn btn-soft lr-btn" style="align-self:center;" onclick="useLodgingArea('${escapeAttr(a.name)}')">숙소 찾기 →</button>
            </div>`).join("")}
          <div style="font-size:10.5px;color:var(--muted);margin-top:6px;line-height:1.45;">일정에 장소가 더 쌓이면 추천도 다시 계산돼요. 마음에 드는 권역을 고르면 숙소 검색칸에 그 이름을 넣어 드려요.</div>
        </div>`;
}

export function useLodgingArea(name) {
  if (!canEdit()) return alert("읽기 전용 권한이라 숙소를 추가할 수 없어요.");
  openBookingModal(null, "hotel");
  const q = document.getElementById("bk-hotel-search-q");
  if (q) q.value = name;
  const s = document.getElementById("bk-sched-search");
  if (s) s.value = name;
  setTimeout(() => { try { searchBookingHotelCoords(); } catch (e) {} }, 120);
}