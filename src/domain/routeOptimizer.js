// @module src/domain/routeOptimizer.js
// 필수 코스 최적화 · 새 루트 생성 · 실제 장소 수집
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { CITY_MEAL_SPOTS, KR_PLACES } from "../config/constants.js";
import { CITY_GEO } from "../config/presets.js";
import { saveState } from "../state/store.js";
import { escapeAttr, escapeHtmlText, fmt } from "../utils/format.js";
import { autoAlertForItem, autoAlertSummary, isBookingFreeTransit } from "./bookingAlerts.js";
import { hydratePlacePhotos, photoRegionOfDay, photoSlotHtml, photoSubjectOf } from "../services/placePhoto.js";
import { googleMapSearchUrl, mapSearchUrl } from "../services/mapLinks.js";
import { OVERPASS_ENDPOINTS, krGazetteerSearch, normPlaceQuery } from "../services/places.js";
import { kakaoCategorySearch, kakaoDocToPlace, kakaoKeywordSearch } from "../services/kakaoMap.js";
import { tripCityKey } from "../ui/lodging.js";
import { tlTimeCat } from "../ui/timeline.js";
import { haversineKm } from "../utils/geo.js";
import { isMemoItem } from "../ui/memo.js";
import { isDomesticTripSafe, kakaoMapsApi } from "../services/mapEngine.js";
import { geocodeByName } from "../ui/hotelSchedule.js";
import { buildDateRangeDays } from "../ui/trips.js";
import { INDOOR_SPOT_RE, cityCenterOf, curatedSpotsForCity, recWeatherFilterSpots, recWeatherLabel, recWeatherMode, recWeatherOn, routeStyleKey, spotIndoorInfo, spotIsOutdoor } from "../ui/recommend.js";
import { KNOWN_SPOT_META } from "../ui/roulette.js";



/* =====================================================================
   예약이 필요한 성격의 장소에 '예약 권장' 배지를 자동으로 붙인다
   (장소 직접 추가 · 추천에서 담기 · 추천 루트 적용 시 공통 사용)
   ===================================================================== */
export const BOOKING_KEYWORDS = [
  { re: /스카이캡슐|해변열차|블루라인파크|케이블카|케이블웨이|스카이웨이|레일웨이|곤돌라|짚라인|루지|크루즈|유람선|관광열차|전망대|스카이워크|루프탑|워터파크|아쿠아리움|테마파크|디즈니|유니버설|레고랜드|액티비티|클래스|체험|투어|가이드/i, label: "예약 권장" },
  { re: /오마카세|파인다이닝|미쉐린|코스요리|디너쇼|뷔페|공연|뮤지컬|콘서트/i, label: "예약 권장" },
  { re: /웨이팅|줄서기|캐치테이블|테이블링|현지 인기|인기 맛집/i, label: "예약 권장" }
];

export function bookingBadgeFor(name) {
  const q = String(name || "");
  if (!q) return "";
  const knownKey = Object.keys(KNOWN_SPOT_META).find(k => q.includes(k));
  if (knownKey && KNOWN_SPOT_META[knownKey].booking) return KNOWN_SPOT_META[knownKey].booking;
  for (const rule of BOOKING_KEYWORDS) {
    if (rule.re.test(q)) return rule.label;
  }
  return "";
}

export function applyAutoBookingBadge(item) {
  if (!item) return "";
  if (isMemoItem(item)) return "";   // 📝 메모에는 예약 배지를 자동으로 붙이지 않는다
  if (item.bookingFree || isBookingFreeTransit(item.transitType)) return "";
  let label = bookingBadgeFor(item.place);
  if (!label && /예약\s*(권장|필수)|예매\s*필수|웨이팅|줄\s*서기|대기가?\s*(길|많)/.test(String(item.memo || ""))) label = "예약 권장";
  if (!label) return "";
  if (!Array.isArray(item.badges)) item.badges = [];
  if (item.badges.some(b => /예약\s*(권장|필수)|예매\s*필수/.test(String(b)))) return "";
  item.badges.push(label);
  item.bookingAuto = true;
  return label;
}

export function applyAutoBookingBadgesToDays() {
  (state.days || []).forEach(d => (d.items || []).forEach(it => applyAutoBookingBadge(it)));
}

export function parseOsmClosedDay(oh) {
  if (!oh) return "";
  const s = String(oh);
  const map = { Mo: "월", Tu: "화", We: "수", Th: "목", Fr: "금", Sa: "토", Su: "일" };
  for (const [en, ko] of Object.entries(map)) {
    if (new RegExp(`${en}\\s+off`, "i").test(s)) return ko;
  }
  if (/Mo-Sa/i.test(s) && !/Su/i.test(s)) return "일";
  if (/Tu-Su/i.test(s) && !/Mo/i.test(s)) return "월";
  return "";
}

export function normalizeSpotName(s) {
  return String(s || "").replace(/\(.*?\)/g, "").replace(/[\s·&,+]/g, "").toLowerCase();
}
export function nameClashes(name, others) {
  const a = normalizeSpotName(name);
  if (!a) return false;
  return (others || []).some(o => {
    const b = normalizeSpotName(o);
    return b && (a.includes(b) || b.includes(a));
  });
}

export function renderMustSpotsList() {
  const box = document.getElementById("must-spots-list");
  if (!box) return;
  if (!mustVisitSpots.length) {
    box.innerHTML = `<span style="font-size:11.5px;color:var(--muted);">아직 추가된 필수 장소가 없어요. 위에서 입력해 주세요!</span>`;
    return;
  }
  box.innerHTML = mustVisitSpots.map((s, i) => `
        <span class="pill" style="gap:6px;">
          📌 ${s.name}${s.closed ? ` <span style="color:var(--danger);">(${s.closed} 휴무)</span>` : ""}
          <button style="border:none;background:none;color:var(--muted);cursor:pointer;font-weight:800;padding:0 2px;" onclick="removeMustSpot(${i})">×</button>
        </span>
      `).join("");
}

export function addMustSpot() {
  const inp = document.getElementById("must-spot-input");
  const raw = inp.value.trim();
  if (!raw) return;
  const parts = raw.split(",").map(x => x.trim()).filter(Boolean);
  parts.forEach(name => {
    const knownKey = Object.keys(KNOWN_SPOT_META).find(k => name.includes(k));
    const autoClosed = knownKey ? KNOWN_SPOT_META[knownKey].closed : "";
    if (!mustVisitSpots.some(x => x.name === name)) {
      mustVisitSpots.push({ name, closed: autoClosed });
    }
  });
  inp.value = "";
  renderMustSpotsList();
}

export function removeMustSpot(idx) {
  mustVisitSpots.splice(idx, 1);
  renderMustSpotsList();
}

export async function geocodeSpot(name, destHint) {
  const knownKey = Object.keys(KNOWN_SPOT_META).find(k => name.includes(k));
  if (knownKey) {
    const m = KNOWN_SPOT_META[knownKey];
    return { name, lat: m.lat, lng: m.lng, cat: m.cat, cost: m.cost, stay: m.stay, desc: m.desc, closed: m.closed, closedChecked: true };
  }
  const gz = krGazetteerSearch(name, 1)[0];
  if (gz && normPlaceQuery(gz.name) === normPlaceQuery(name)) {
    return { name, lat: gz.lat, lng: gz.lng, cat: "필수", cost: 0, stay: "체류 60분", desc: `${gz.name} · ${gz.sub || "추천 명소"}`, closed: "", closedChecked: false };
  }
  // 🗺️ 국내는 카카오맵으로 '여행지 + 장소명'을 찾는다 (한글 상호·명소 정확도)
  if (kakaoMapsApi() && isDomesticTripSafe() && /[가-힣]/.test(String(destHint || "") + String(name || ""))) {
    try {
      const docs = await kakaoKeywordSearch(`${destHint || ""} ${name}`.trim(), { limit: 8 });
      const places = docs.map(d => kakaoDocToPlace(d, name)).filter(Boolean);
      const nq = normPlaceQuery(name);
      const pick = places.find(p => normPlaceQuery(p.name) === nq)
        || places.find(p => normPlaceQuery(p.name).includes(nq) || nq.includes(normPlaceQuery(p.name)))
        || places[0];
      if (pick) {
        return {
          name,
          lat: pick.lat,
          lng: pick.lng,
          cat: "필수",
          cost: 0,
          stay: "체류 60분",
          desc: [pick.name, pick.sub].filter(Boolean).join(" · ") || "필수 방문 장소",
          closed: "",
          closedChecked: false,
          placeUrl: pick.placeUrl || ""
        };
      }
    } catch (e) { /* 카카오 실패 → OSM 보조 */; }
  }
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&extratags=1&limit=1&q=${encodeURIComponent(destHint + " " + name)}`;
    const r = await fetch(url);
    const arr = await r.json();
    if (arr && arr[0]) {
      const oh = arr[0].extratags?.opening_hours || "";
      const osmClosed = parseOsmClosedDay(oh);
      return {
        name,
        lat: parseFloat(arr[0].lat),
        lng: parseFloat(arr[0].lon),
        cat: "필수",
        cost: 0,
        stay: "체류 60분",
        desc: oh ? `영업시간: ${oh}` : "필수 방문 장소 (방문 전 영업일 확인 권장)",
        closed: osmClosed,
        closedChecked: Boolean(oh)
      };
    }
  } catch {}
  return { name, lat: null, lng: null, cat: "필수", cost: 0, stay: "체류 60분", desc: "필수 방문 장소 (방문 전 영업일 확인 권장)", closed: "", closedChecked: false };
}

export async function optimizeMustVisitRoute() {
  if (!mustVisitSpots.length) {
    const pending = document.getElementById("must-spot-input").value.trim();
    if (pending) addMustSpot();
  }
  if (!mustVisitSpots.length) return alert("꼭 가야 하는 장소를 1개 이상 추가해 주세요!");
  const destRaw = document.getElementById("must-dest").value.trim() || "부산";
  const startStr = document.getElementById("must-start").value;
  const endStr = document.getElementById("must-end").value;
  if (!startStr || !endStr || endStr < startStr) return alert("여행 시작일과 종료일을 확인해 주세요.");

  const resBox = document.getElementById("must-results");
  resBox.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);padding:20px;">🧠 1차 휴무일 검증 → 2차 권역 클러스터링 → 3차 최단 동선 정렬 중...</div>`;

  // Pass 1: Resolve coordinates & closed days automatically
  const resolved = [];
  for (const s of mustVisitSpots) {
    const geo = await geocodeSpot(s.name, destRaw);
    resolved.push({ ...geo, closed: geo.closed || s.closed || "" });
  }

  const days = buildDateRangeDays(startStr, endStr, destRaw);
  const wdays = ["일","월","화","수","목","금","토"];
  const dayBuckets = days.map(d => {
    const wd = wdays[new Date(d.date + "T00:00:00").getDay()];
    return { dayObj: d, weekday: wd, spots: [] };
  });

  const warnings = [];
  // Pass 2: Assign spots respecting closed days + nearest cluster centroid
  const maxPerDay = Math.max(2, Math.ceil(resolved.length / days.length));
  // Sort constrained spots (those with closed days) first so they get priority placement
  const orderedInput = [...resolved].sort((a, b) => (b.closed ? 1 : 0) - (a.closed ? 1 : 0));

  orderedInput.forEach(spot => {
    const openBuckets = dayBuckets.filter(b => !spot.closed || b.weekday !== spot.closed);
    const candidates = openBuckets.length ? openBuckets : dayBuckets;
    if (!openBuckets.length) {
      warnings.push(`⚠️ '${spot.name}'은(는) ${spot.closed}요일 휴무이나 여행 기간 전체가 해당 요일입니다.`);
    }

    // Score each candidate day: prefer balanced count + geographic closeness to spots already on that day
    let bestBucket = candidates[0];
    let bestScore = Infinity;
    candidates.forEach(b => {
      let distPenalty = 0;
      const withCoords = b.spots.filter(x => x.lat && spot.lat);
      if (withCoords.length) {
        const avgLat = withCoords.reduce((s, x) => s + x.lat, 0) / withCoords.length;
        const avgLng = withCoords.reduce((s, x) => s + x.lng, 0) / withCoords.length;
        distPenalty = haversineKm(avgLat, avgLng, spot.lat, spot.lng);
      }
      const loadPenalty = b.spots.length * 4.5 + (b.spots.length >= maxPerDay ? 20 : 0);
      const score = distPenalty + loadPenalty;
      if (score < bestScore) { bestScore = score; bestBucket = b; }
    });
    bestBucket.spots.push({
      ...spot,
      must: true,
      holidayNote: spot.closed ? `${spot.closed} 휴무 회피 배치` : ""
    });
  });

  // Pass 3: 필수 장소를 최근접 이웃 순서로 정렬하고, 하루 골격(점심·식후 카페·저녁)에 맞춰 끼워 넣는다
  const cityKey = krCityKeyOf(destRaw);
  const domestic = routeDestIsDomestic(destRaw);
  const weatherOn = recWeatherOn();
  const center = await destinationAnchorOf(destRaw, cityKey);
  const registry = makeRouteNameRegistry();
  const mustStyleKey = "balanced";
  let cityPool = cityKey ? [...(CITY_ROUTE_SPOTS[cityKey] || [])] : [];
  if (cityKey) {
    KR_PLACES.filter(p => p.c === cityKey && /attraction|nature|area/.test(p.k)).forEach(p => {
      const nk = normPlaceQuery(p.n);
      if (cityPool.some(x => normPlaceQuery(x.name) === nk)) return;
      cityPool.push({ name: p.n, cat: p.k === "area" ? "산책" : "관광", lat: p.lat, lng: p.lng, cost: 0, desc: p.s || "", indoor: (p.k === "nature" || p.k === "area") ? false : undefined });
    });
  }
  // 필수 장소 주변의 실제 명소도 후보에 더한다 (국내·해외 공통)
  if (center) {
    resBox.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);padding:18px;font-size:13px;line-height:1.6;">🏛️ '${destRaw}'의 실제 명소·맛집·카페를 찾고 있어요...</div>`;
    const live = await fetchRouteSights(destRaw, center, domestic, weatherOn);
    live.forEach(row => {
      const k = normPlaceQuery(row.name);
      if (!k || cityPool.some(x => normPlaceQuery(x.name) === k)) return;
      cityPool.push(row);
    });
  }
  cityPool = cityPool
    .filter(p => !isCafeSpot(p) && !isFoodSpot(p))
    .filter(p => !weatherOn || !spotIsOutdoor(p));

  for (let bi = 0; bi < dayBuckets.length; bi++) {
    const b = dayBuckets[bi];
    // Nearest neighbor order starting from first spot with coords
    const ordered = [];
    const rem = [...b.spots];
    if (rem.length) {
      ordered.push(rem.shift());
      while (rem.length) {
        const last = ordered[ordered.length - 1];
        let bestIdx = 0, bestD = Infinity;
        rem.forEach((cand, idx) => {
          const d = (last.lat && cand.lat) ? haversineKm(last.lat, last.lng, cand.lat, cand.lng) : 999;
          if (d < bestD) { bestD = d; bestIdx = idx; }
        });
        ordered.push(rem.splice(bestIdx, 1)[0]);
      }
    }

    // 필수 장소가 적은 날은 주변의 실제 명소로 채워 '점심·카페·저녁' 사이가 비지 않게 한다 (휴무일·중복 회피)
    const want = Math.max(routeSightSlotsFor(bi, days.length, mustStyleKey), Math.min(3, ordered.length));
    let fillGuard = 0;
    while (ordered.length < want && fillGuard++ < 3) {
      const usedNames = new Set(dayBuckets.flatMap(x => x.spots.map(s => s.name)).concat(ordered.map(s => s.name)));
      const usedArr = [...usedNames];
      const anchor = ordered[ordered.length - 1];
      let avail = cityPool.filter(p => {
        if (usedNames.has(p.name)) return false;
        if (registry.has(p.name)) return false;
        if (nameClashes(p.name, usedArr)) return false;
        const kk = Object.keys(KNOWN_SPOT_META).find(k => p.name.includes(k));
        if (kk && KNOWN_SPOT_META[kk].closed === b.weekday) return false;
        return true;
      });
      if (!avail.length && anchor && typeof anchor.lat === "number") {
        const more = await fetchRoutePlaces(weatherOn ? "indoorSight" : "sight", anchor.lat, anchor.lng, {
          domestic, radius: domestic ? 4000 : 2500, limit: 14, destName: destRaw, indoorOnly: weatherOn
        });
        avail = more.filter(p => !usedNames.has(p.name) && !registry.has(p.name) && !nameClashes(p.name, usedArr));
      }
      if (!avail.length) break;
      avail.sort((a, c) => {
        if (!anchor || !anchor.lat) return 0;
        return haversineKm(anchor.lat, anchor.lng, a.lat, a.lng) - haversineKm(anchor.lat, anchor.lng, c.lat, c.lng);
      });
      const pick = avail[0];
      const filler = { ...pick, closed: "", holidayNote: "주변 동선 보완 추천" };
      ordered.push(filler);
      b.spots.push(filler);
    }

    ordered.forEach(s => registry.add(s.name));
    resBox.innerHTML = `<div class="card" style="text-align:center;color:var(--muted);padding:18px;font-size:13px;line-height:1.6;">🍽️ '${destRaw}' 실제 맛집·카페를 찾고 있어요... (${bi + 1}/${dayBuckets.length}일차)</div>`;
    const mealPools = await buildRouteMealPoolsForDay(destRaw, cityKey, ordered, domestic, weatherOn);
    const takeMeal = makeRouteMealPicker(mealPools, destRaw, weatherOn, registry);
    b.dayObj.items = buildPacedDayItems({
      day: b.dayObj, dayIndex: bi, totalDays: days.length, styleKey: mustStyleKey,
      sights: ordered, takeMeal, weatherOn, sourceBadge: "최적 동선", mapDomestic: domestic
    });
  }

  window._generatedRoutePlan = { dest: destRaw, startDate: startStr, endDate: endStr, days };
  resBox.innerHTML = routePaceNoteHtml() + (warnings.length ? `<div class="card" style="background:var(--warn-bg);border-color:#fde68a;font-size:12px;">${warnings.join("<br>")}</div>` : "") +
    days.map(d => `
          <div class="card">
            <div style="font-weight:800;font-size:14px;color:var(--ocean-dark);margin-bottom:6px;">📅 ${d.label} · ${d.date}</div>
            ${d.items.map((it, idx) => `
              <div style="display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-bottom:1px dashed var(--border);font-size:12.5px;">
                ${photoSlotHtml(photoSubjectOf(it) || it.place, photoRegionOfDay(d), "sm", tlTimeCat(it))}
                <div style="flex:1;min-width:0;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                    <div style="display:flex;align-items:center;gap:5px;min-width:0;"><span class="tl-time tt-${tlTimeCat(it)} tl-stop-num" style="flex:0 0 auto;">${idx + 1}</span> <span style="min-width:0;">${escapeHtmlText(it.place || "")}</span></div>
                    <div style="font-weight:700;color:var(--ocean-dark);flex:0 0 auto;">${it.costTotal ? fmt(it.costTotal) : ""}</div>
                  </div>
                  <div style="font-size:11px;color:var(--muted);margin-top:2px;">
                    ${[it.moveMode, (it.badges || []).join(" · ")].filter(Boolean).join(" · ") || "&nbsp;"}
                  </div>
                </div>
              </div>
            `).join("")}
          </div>
        `).join("") + `
        <button class="btn btn-primary" style="width:100%;margin-bottom:12px;" onclick="applyGeneratedRoute()">🗓️ 이 최적 루트로 내 일정 채우기</button>
      `;
  try { hydratePlacePhotos(resBox); } catch (e) { console.warn(e); }
}

export const CITY_ROUTE_SPOTS = {
  "부산": [
    { name: "부산역 & 본전돼지국밥", cat: "음식점", lat: 35.1165, lng: 129.0432, cost: 22000, stay: "체류 50분", desc: "도착 직후 든든한 돼지국밥 한 그릇" },
    { name: "광안리 해수욕장 & 해변산책", cat: "관광", lat: 35.1532, lng: 129.1187, cost: 0, stay: "체류 60분", desc: "광안대교 정면 오션뷰 산책" },
    { name: "차선책 (광안리 오션뷰 카페)", cat: "카페", lat: 35.1544, lng: 129.1202, cost: 13000, stay: "체류 60분", desc: "통창 너머 광안대교 뷰 감성 카페" },
    { name: "다리집 (남천동 떡볶이)", cat: "음식점", lat: 35.1436, lng: 129.1103, cost: 18000, stay: "체류 45분", desc: "부산 대표 가래떡 떡볶이·오징어튀김" },
    { name: "해운대 블루라인파크 스카이캡슐", cat: "관광", lat: 35.1617, lng: 129.1912, cost: 35000, stay: "체류 40분", desc: "해안 절경 모노레일 코스" },
    { name: "전포 카페거리 & 이재모피자", cat: "음식점", lat: 35.1558, lng: 129.0628, cost: 32000, stay: "체류 70분", desc: "치즈 듬뿍 부산 시그니처 피자 & 카페 투어" },
    { name: "흰여울문화마을", cat: "관광", lat: 35.0789, lng: 129.0445, cost: 0, stay: "체류 70분", desc: "바다 절벽 산책로 & 포토 스팟" },
    { name: "국제시장 & 부평깡통시장", cat: "관광", lat: 35.0998, lng: 129.0273, cost: 20000, stay: "체류 70분", desc: "이가네 떡볶이·씨앗호떡 먹방" }
  ],
  "제주": [
    { name: "자매국수 (고기국수)", cat: "음식점", lat: 33.4985, lng: 126.5269, cost: 20000, stay: "체류 45분", desc: "공항 근처 제주 대표 고기국수" },
    { name: "애월 카페거리 (봄날·노티드)", cat: "카페", lat: 33.4628, lng: 126.3095, cost: 16000, stay: "체류 60분", desc: "에메랄드빛 애월 바다 오션뷰 카페" },
    { name: "협재 해수욕장", cat: "관광", lat: 33.3942, lng: 126.2397, cost: 0, stay: "체류 60분", desc: "비양도가 보이는 투명한 에메랄드 해변" },
    { name: "성산일출봉 & 광치기해변", cat: "관광", lat: 33.4581, lng: 126.9425, cost: 10000, stay: "체류 80분", desc: "제주의 대표 유네스코 자연경관" },
    { name: "함덕 해수욕장 & 델문도", cat: "카페", lat: 33.5431, lng: 126.6693, cost: 15000, stay: "체류 60분", desc: "바다 위 데크에서 즐기는 오션뷰 커피" },
    { name: "동문시장 야시장", cat: "음식점", lat: 33.5122, lng: 126.5284, cost: 28000, stay: "체류 60분", desc: "딱새우회·흑돼지 꼬치 등 저녁 먹거리" }
  ],
  "강릉": [
    { name: "동화가든 (원조 짬뽕순두부)", cat: "음식점", lat: 37.7911, lng: 128.9144, cost: 24000, stay: "체류 50분", desc: "초당순두부마을 대표 맛집" },
    { name: "안목해변 커피거리", cat: "카페", lat: 37.7723, lng: 128.9476, cost: 14000, stay: "체류 60분", desc: "동해 바다 바로 앞 루프탑 카페" },
    { name: "경포호 & 경포해변", cat: "관광", lat: 37.8056, lng: 128.9073, cost: 0, stay: "체류 60분", desc: "소나무 숲길과 해변 산책" },
    { name: "강릉 중앙시장", cat: "음식점", lat: 37.7541, lng: 128.8986, cost: 22000, stay: "체류 60분", desc: "닭강정·어묵고로케·오징어순대" },
    { name: "주문진 도깨비 촬영지 & 수산시장", cat: "관광", lat: 37.8935, lng: 128.8305, cost: 25000, stay: "체류 70분", desc: "동해 방파제 포토존 & 회 한 접시" },
    { name: "아르떼뮤지엄 강릉", cat: "관광", lat: 37.7879, lng: 128.9098, cost: 34000, stay: "체류 70분", desc: "비가 와도 좋은 몰입형 미디어아트" }
  ],
  "여수": [
    { name: "여수 해상케이블카", cat: "관광", lat: 34.7385, lng: 127.7466, cost: 30000, stay: "체류 50분", desc: "여수 바다 위를 가로지르는 크리스탈 캐빈" },
    { name: "이순신광장 & 좌수영바게트버거", cat: "음식점", lat: 34.7393, lng: 127.7359, cost: 16000, stay: "체류 45분", desc: "여수 대표 길거리 간식 & 산책" },
    { name: "낭만포차거리", cat: "음식점", lat: 34.7366, lng: 127.7429, cost: 45000, stay: "체류 80분", desc: "돌산대교 야경 보며 해물삼합" },
    { name: "모이핀 오션뷰 카페", cat: "카페", lat: 34.7042, lng: 127.7681, cost: 16000, stay: "체류 60분", desc: "돌산읍 대형 오션뷰 포토 카페" },
    { name: "오동도 동백숲 산책", cat: "관광", lat: 34.7453, lng: 127.7664, cost: 0, stay: "체류 70분", desc: "바다와 어우러진 섬 산책로" }
  ],
  "경주": [
    { name: "황리단길 맛집 & 소품샵", cat: "음식점", lat: 35.8375, lng: 129.2097, cost: 28000, stay: "체류 80분", desc: "한옥 감성 거리 & 십원빵·경주맛집" },
    { name: "대릉원 & 첨성대", cat: "관광", lat: 35.8347, lng: 129.2190, cost: 0, stay: "체류 60분", desc: "신라 고분 산책 & 포토존" },
    { name: "동궁과 월지 (안압지) 야경", cat: "관광", lat: 35.8348, lng: 129.2266, cost: 6000, stay: "체류 50분", desc: "물빛 반영이 아름다운 야경 명소" },
    { name: "황리단길 한옥 카페 (올리브·스컹크웍스)", cat: "카페", lat: 35.8388, lng: 129.2102, cost: 14000, stay: "체류 60분", desc: "고즈넉한 한옥 마당 감성 카페" },
    { name: "불국사", cat: "관광", lat: 35.7900, lng: 129.3320, cost: 0, stay: "체류 70분", desc: "신라 천년의 대표 사찰" }
  ],
  "서울": [
    { name: "서촌 & 통인시장", cat: "음식점", lat: 37.5806, lng: 126.9699, cost: 20000, stay: "체류 60분", desc: "기름떡볶이 & 한옥 골목 산책" },
    { name: "경복궁 & 국립현대미술관", cat: "관광", lat: 37.5796, lng: 126.9770, cost: 6000, stay: "체류 80분", desc: "도심 속 고궁과 전시 산책" },
    { name: "북촌한옥마을 & 삼청동", cat: "관광", lat: 37.5826, lng: 126.9830, cost: 0, stay: "체류 70분", desc: "한옥 골목과 갤러리·찻집 산책" },
    { name: "인사동 & 익선동 한옥골목", cat: "관광", lat: 37.5746, lng: 126.9900, cost: 0, stay: "체류 60분", desc: "전통 공예 거리와 한옥 카페 골목" },
    { name: "광장시장 먹자골목", cat: "음식점", lat: 37.5700, lng: 126.9998, cost: 18000, stay: "체류 50분", desc: "녹두빈대떡·육회·마약김밥" },
    { name: "동대문디자인플라자(DDP)", cat: "관광", lat: 37.5665, lng: 127.0092, cost: 0, stay: "체류 60분", desc: "전시와 야간 조명이 예쁜 복합문화공간" },
    { name: "성수동 카페거리", cat: "카페", lat: 37.5446, lng: 127.0560, cost: 16000, stay: "체류 70분", desc: "트렌디한 팝업 & 로스터리 카페" },
    { name: "서울숲", cat: "관광", lat: 37.5443, lng: 127.0374, cost: 0, stay: "체류 70분", desc: "숲 산책과 뚝섬한강 연결 코스" },
    { name: "뚝섬한강공원", cat: "관광", lat: 37.5295, lng: 127.0668, cost: 0, stay: "체류 60분", desc: "한강 자전거·피크닉" },
    { name: "홍대입구 & 연남동 카페골목", cat: "카페", lat: 37.5572, lng: 126.9245, cost: 15000, stay: "체류 70분", desc: "연트럴파크 카페·소품샵" },
    { name: "여의도 한강공원 & 더현대 서울", cat: "관광", lat: 37.5260, lng: 126.9284, cost: 25000, stay: "체류 90분", desc: "한강 피크닉 & 쇼핑" },
    { name: "남산서울타워 야경", cat: "관광", lat: 37.5512, lng: 126.9882, cost: 20000, stay: "체류 60분", desc: "서울 시내 파노라마 야경" },
    { name: "명동 & 을지로 쇼핑거리", cat: "관광", lat: 37.5636, lng: 126.9850, cost: 0, stay: "체류 70분", desc: "쇼핑·길거리 간식·야경" },
    { name: "을지로 노가리골목", cat: "음식점", lat: 37.5665, lng: 126.9883, cost: 22000, stay: "체류 70분", desc: "노가리·골뱅이와 생맥주" },
    { name: "잠실 롯데월드타워 & 석촌호수", cat: "관광", lat: 37.5126, lng: 127.1025, cost: 29000, stay: "체류 80분", desc: "서울스카이 전망대와 호수 산책" },
    { name: "코엑스 & 별마당도서관", cat: "관광", lat: 37.5118, lng: 127.0590, cost: 0, stay: "체류 60분", desc: "실내 전시·서점·쇼핑" },
    { name: "경리단길 & 이태원", cat: "카페", lat: 37.5396, lng: 126.9902, cost: 15000, stay: "체류 60분", desc: "남산 아래 골목 카페·바" },
    { name: "반포한강공원 달빛무지개분수", cat: "관광", lat: 37.5106, lng: 126.9950, cost: 0, stay: "체류 50분", desc: "밤 분수쇼와 한강 야경" }
  ],
  "대구": [
    { name: "동성로 쇼핑거리", cat: "관광", lat: 35.8695, lng: 128.5950, cost: 0, stay: "체류 70분", desc: "대구 중심 쇼핑·먹거리" },
    { name: "서문시장 야시장", cat: "음식점", lat: 35.8685, lng: 128.5800, cost: 18000, stay: "체류 60분", desc: "납작만두·전참시 먹거리" },
    { name: "김광석다시그리기길", cat: "관광", lat: 35.8590, lng: 128.6060, cost: 0, stay: "체류 50분", desc: "벽화 골목과 라이브 카페" },
    { name: "앞산 케이블카 & 전망대", cat: "관광", lat: 35.8230, lng: 128.5760, cost: 12000, stay: "체류 70분", desc: "대구 시내 파노라마" },
    { name: "수성못 & 카페거리", cat: "카페", lat: 35.8280, lng: 128.6170, cost: 15000, stay: "체류 60분", desc: "호수 산책과 카페" }
  ],
  "전주": [
    { name: "전주한옥마을", cat: "관광", lat: 35.8147, lng: 127.1530, cost: 0, stay: "체류 90분", desc: "한옥 골목·한복·비빔밥" },
    { name: "경기전", cat: "관광", lat: 35.8150, lng: 127.1490, cost: 0, stay: "체류 50분", desc: "한옥마을 안 사적지" },
    { name: "남부시장 & 청년몰", cat: "음식점", lat: 35.8095, lng: 127.1470, cost: 18000, stay: "체류 60분", desc: "야시장·청년몰 먹거리" },
    { name: "자만벽화마을", cat: "관광", lat: 35.8130, lng: 127.1420, cost: 0, stay: "체류 50분", desc: "언덕 벽화 골목" },
    { name: "전주 객사 & 한옥 카페", cat: "카페", lat: 35.8180, lng: 127.1480, cost: 13000, stay: "체류 60분", desc: "고즈넉한 한옥 카페" }
  ],
  "속초": [
    { name: "속초중앙시장", cat: "음식점", lat: 38.2045, lng: 128.5905, cost: 20000, stay: "체류 60분", desc: "닭강정·아바이순대" },
    { name: "청초호 & 영금정", cat: "관광", lat: 38.1940, lng: 128.5960, cost: 0, stay: "체류 60분", desc: "호수와 바다를 잇는 산책" },
    { name: "설악산 소공원", cat: "관광", lat: 38.1750, lng: 128.4650, cost: 0, stay: "체류 90분", desc: "국립공원 입구 산책" },
    { name: "낙산사", cat: "관광", lat: 38.1250, lng: 128.6280, cost: 4000, stay: "체류 70분", desc: "바다를 품은 사찰" },
    { name: "해변 오션뷰 카페", cat: "카페", lat: 38.2010, lng: 128.5980, cost: 14000, stay: "체류 60분", desc: "동해 바다 통창 카페" }
  ],
  "인천": [
    { name: "인천 차이나타운", cat: "음식점", lat: 37.4760, lng: 126.6180, cost: 20000, stay: "체류 70분", desc: "짬뽕·공갈빵 골목" },
    { name: "월미도 & 바다열차", cat: "관광", lat: 37.4750, lng: 126.5960, cost: 8000, stay: "체류 70분", desc: "바다 전망 유원지" },
    { name: "송도센트럴파크", cat: "관광", lat: 37.3900, lng: 126.6390, cost: 0, stay: "체류 70분", desc: "호수 산책과 카페" },
    { name: "자유공원", cat: "관광", lat: 37.4757, lng: 126.6225, cost: 0, stay: "체류 50분", desc: "항구와 시내 전망" },
    { name: "개항장 카페거리", cat: "카페", lat: 37.4750, lng: 126.6170, cost: 14000, stay: "체류 60분", desc: "근대 건축 카페" }
  ],
  "대전": [
    { name: "성심당 본점", cat: "음식점", lat: 36.3270, lng: 127.4270, cost: 12000, stay: "체류 40분", desc: "튀김소보로·부추빵" },
    { name: "한밭수목원", cat: "관광", lat: 36.3670, lng: 127.3880, cost: 0, stay: "체류 70분", desc: "도심 수목원 산책" },
    { name: "대전 중앙시장", cat: "음식점", lat: 36.3300, lng: 127.4270, cost: 16000, stay: "체류 50분", desc: "시장 먹거리" },
    { name: "엑스포과학공원", cat: "관광", lat: 36.3740, lng: 127.3850, cost: 0, stay: "체류 60분", desc: "한빛탑과 과학관" },
    { name: "대청호 카페", cat: "카페", lat: 36.4770, lng: 127.4840, cost: 14000, stay: "체류 60분", desc: "호수 뷰 카페" }
  ],
  "광주": [
    { name: "충장로 & 금남로", cat: "관광", lat: 35.1480, lng: 126.9150, cost: 0, stay: "체류 70분", desc: "쇼핑·먹거리 중심" },
    { name: "국립아시아문화전당", cat: "관광", lat: 35.1470, lng: 126.9190, cost: 0, stay: "체류 70분", desc: "전시·공연 복합공간" },
    { name: "양림동 역사마을", cat: "관광", lat: 35.1390, lng: 126.9130, cost: 0, stay: "체류 60분", desc: "근대 건축과 카페 골목" },
    { name: "무등산", cat: "관광", lat: 35.1340, lng: 126.9880, cost: 0, stay: "체류 90분", desc: "국립공원 등산·전망" },
    { name: "광주 맛집 골목", cat: "음식점", lat: 35.1490, lng: 126.9110, cost: 20000, stay: "체류 60분", desc: "한정식·상추튀김" }
  ],
  "춘천": [
    { name: "남이섬", cat: "관광", lat: 37.7910, lng: 127.5250, cost: 16000, stay: "체류 90분", desc: "섬 산책·자전거" },
    { name: "소양강댐 & 스카이워크", cat: "관광", lat: 37.9470, lng: 127.8170, cost: 3000, stay: "체류 60분", desc: "호수 전망" },
    { name: "춘천 닭갈비 골목", cat: "음식점", lat: 37.8800, lng: 127.7260, cost: 18000, stay: "체류 60분", desc: "명동 닭갈비 골목" },
    { name: "강촌 레일바이크", cat: "관광", lat: 37.8050, lng: 127.6330, cost: 25000, stay: "체류 70분", desc: "북한강 철길 자전거" }
  ],
  "포항": [
    { name: "호미곶 해맞이광장", cat: "관광", lat: 36.0750, lng: 129.5680, cost: 0, stay: "체류 60분", desc: "상생의 손·일출" },
    { name: "영일대 해수욕장", cat: "관광", lat: 36.0500, lng: 129.3800, cost: 0, stay: "체류 60분", desc: "해변 야경" },
    { name: "스페이스워크", cat: "관광", lat: 36.0550, lng: 129.3630, cost: 0, stay: "체류 50분", desc: "환호공원 스카이워크" },
    { name: "죽도시장", cat: "음식점", lat: 36.0320, lng: 129.3650, cost: 20000, stay: "체류 60분", desc: "과메기·물회" }
  ],
  "목포": [
    { name: "목포 해상케이블카", cat: "관광", lat: 34.7900, lng: 126.3830, cost: 22000, stay: "체류 60분", desc: "바다 위 케이블카" },
    { name: "유달산", cat: "관광", lat: 34.7950, lng: 126.3750, cost: 0, stay: "체류 60분", desc: "노적봉·전망" },
    { name: "목포 홍어거리", cat: "음식점", lat: 34.7890, lng: 126.3800, cost: 25000, stay: "체류 60분", desc: "홍어삼합·세발낙지" },
    { name: "근대역사관 카페", cat: "카페", lat: 34.7870, lng: 126.3820, cost: 13000, stay: "체류 50분", desc: "옛 건물 카페" }
  ],
  "통영": [
    { name: "동피랑벽화마을", cat: "관광", lat: 34.8450, lng: 128.4180, cost: 0, stay: "체류 60분", desc: "바다 내려다보는 벽화 골목" },
    { name: "통영케이블카", cat: "관광", lat: 34.8230, lng: 128.3990, cost: 17000, stay: "체류 60분", desc: "미륵산 케이블카" },
    { name: "중앙시장 & 서호시장", cat: "음식점", lat: 34.8440, lng: 128.4230, cost: 20000, stay: "체류 60분", desc: "충무김밥·꿀빵" },
    { name: "강구안 오션뷰 카페", cat: "카페", lat: 34.8420, lng: 128.4250, cost: 13000, stay: "체류 50분", desc: "항구 뷰 카페" }
  ],
  "군산": [
    { name: "군산근대역사박물관", cat: "관광", lat: 35.9880, lng: 126.7100, cost: 0, stay: "체류 60분", desc: "근대 건축 거리" },
    { name: "경암동 철길마을", cat: "관광", lat: 35.9770, lng: 126.7470, cost: 0, stay: "체류 50분", desc: "철길 위 벽화 골목" },
    { name: "이성당", cat: "음식점", lat: 35.9830, lng: 126.7120, cost: 8000, stay: "체류 30분", desc: "단팥빵·야채빵 노포" },
    { name: "새만금 방조제", cat: "관광", lat: 35.8500, lng: 126.6000, cost: 0, stay: "체류 50분", desc: "바람길 드라이브" }
  ],
  "안동": [
    { name: "하회마을", cat: "관광", lat: 36.5390, lng: 128.5180, cost: 5000, stay: "체류 90분", desc: "전통 한옥 마을" },
    { name: "월영교", cat: "관광", lat: 36.5510, lng: 128.7329, cost: 0, stay: "체류 50분", desc: "호수 위 목교 야경" },
    { name: "안동찜닭 골목", cat: "음식점", lat: 36.5650, lng: 128.7290, cost: 20000, stay: "체류 60분", desc: "안동찜닭 원조 골목" },
    { name: "안동 한옥 카페", cat: "카페", lat: 36.5600, lng: 128.7300, cost: 12000, stay: "체류 50분", desc: "고즈넉한 한옥 카페" }
  ],
  "수원": [
    { name: "수원화성", cat: "관광", lat: 37.2880, lng: 127.0140, cost: 1000, stay: "체류 80분", desc: "성곽 산책·야경" },
    { name: "화성행궁", cat: "관광", lat: 37.2820, lng: 127.0140, cost: 1500, stay: "체류 60분", desc: "행궁과 정원" },
    { name: "행리단길", cat: "카페", lat: 37.2800, lng: 127.0090, cost: 14000, stay: "체류 60분", desc: "카페·소품샵 골목" },
    { name: "수원 통닭거리", cat: "음식점", lat: 37.2770, lng: 127.0170, cost: 18000, stay: "체류 60분", desc: "옛 통닭 골목" }
  ]
};
// 🚫 '로컬 맛집'·'실내 식당가'·'백화점 카페' 같은 가짜 이름 생성기는 없앴다.
//    후보가 모자라면 실제 장소를 API에서 더 받아 오고, 그래도 없으면 그 자리를 비운다.

export function routeTimeToMin(t) {
  const m = String(t || "").match(/(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}
export function routeMinToTime(min) {
  const m = Math.max(0, Math.round(min));
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

export function isCafeSpot(p) {
  const t = `${p?.cat || ""} ${p?.purpose || ""} ${p?.name || ""}`;
  return /카페|커피|로스터리|베이커리|디저트|브런치|찻집/.test(t);
}
export function isFoodSpot(p) {
  if (isCafeSpot(p)) return false;
  const t = `${p?.cat || ""} ${p?.purpose || ""} ${p?.name || ""}`;
  return /음식점|식당|맛집|국밥|분식|떡볶이|피자|치킨|갈비|냉면|칼국수|만두|삼계탕|닭한마리|빈대떡|회|초밥|덮밥|카츠|밀면|짬뽕|순두부|곰탕|포차|이자카야|야시장|시장|복국|게장|곱창|순대|김밥/.test(t);
}

// 여행 전체에서 같은 곳이 두 번 나오지 않게 하는 이름 장부
export function makeRouteNameRegistry() {
  const keys = [];
  const keyOf = (s) => normPlaceQuery(s);
  return {
    has(name) {
      const k = keyOf(name);
      if (!k) return true;
      return keys.some(u => u.includes(k) || k.includes(u));
    },
    add(name) {
      const k = keyOf(name);
      if (k && !keys.includes(k)) keys.push(k);
    }
  };
}

// 도시별 맛집·카페 후보 (전용 풀 → 기존 추천 풀 순서, 이름 중복 제거)
export function routeMealSpotPools(dest, cityKey) {
  const foods = [], cafes = [];
  const seen = (name) => {
    const k = normPlaceQuery(name);
    return !k || [...foods, ...cafes].some(x => {
      const k2 = normPlaceQuery(x.name);
      return k2.includes(k) || k.includes(k2);
    });
  };
  const add = (arr, row, kind) => {
    if (!row || !row.name || seen(row.name)) return;
    arr.push({
      name: row.name,
      lat: row.lat, lng: row.lng,
      cost: row.cost || (kind === "cafe" ? 14000 : 26000),
      desc: row.desc || "",
      cat: kind === "cafe" ? "카페" : "음식점",
      kind,
      indoor: kind === "cafe" ? true : row.indoor
    });
  };
  const table = CITY_MEAL_SPOTS[cityKey] || null;
  (table?.food || []).forEach(r => add(foods, r, "food"));
  (table?.cafe || []).forEach(r => add(cafes, r, "cafe"));
  const legacy = [...(CITY_ROUTE_SPOTS[cityKey] || []), ...(cityKey ? curatedSpotsForCity(cityKey) : [])];
  legacy.forEach(p => {
    const row = { name: p.name, lat: p.lat, lng: p.lng, cost: p.cost, desc: p.desc || "" };
    if (isCafeSpot(p)) add(cafes, row, "cafe");
    else if (isFoodSpot(p)) add(foods, row, "food");
  });
  return { foods, cafes };
}

// 점심·저녁(food)과 식후 카페(cafe)를 하루 한 번씩, 중복 없이 뽑는다
// · 후보가 떨어지면 '경주 실내 식당가' 같은 가짜 이름을 만들지 않고 그 자리를 비운다.
//   그날 동선 주변의 실제 후보를 미리 받아 두므로(buildRouteMealPoolsForDay) 정상 상황에선 비지 않는다.
export function makeRouteMealPicker(pools, dest, weatherOn, registry) {
  const reg = registry || makeRouteNameRegistry();
  const keep = (list) => (weatherOn ? list.filter(s => !spotIsOutdoor(s)) : list);
  const foods = keep((pools && pools.foods) || []);
  const cafes = keep((pools && pools.cafes) || []);
  const distTo = (row, anchor) => (row.lat && row.lng && anchor && anchor.lat && anchor.lng)
    ? haversineKm(anchor.lat, anchor.lng, row.lat, row.lng) : 999;
  const pickFrom = (list, anchor) => {
    // 앞 일정에서 가까운 곳을 먼저 고른다 (하루 동선이 도시를 가로지르지 않게)
    let best = -1, bestD = Infinity;
    list.forEach((row, idx) => {
      if (reg.has(row.name)) return;
      const d = distTo(row, anchor);
      if (d < bestD - 1e-9) { bestD = d; best = idx; }
    });
    if (best < 0) return null;
    const row = list[best];
    reg.add(row.name);
    return row;
  };
  return (kind, anchor) => pickFrom(kind === "cafe" ? cafes : foods, anchor);
}

/* =====================================================================
   🌍 실제 장소 수집 — 국내는 카카오맵, 해외는 OSM(Overpass · Photon · Nominatim)
   · 예전에는 후보가 모자랄 때 '경주 실내 식당가'·'경주 백화점 카페' 같은 가짜 이름을
     만들어 넣었다. 이제는 실제 상호·좌표·주소가 있는 장소만 쓴다.
   · 카카오맵은 국내 전용 — 해외 여행에서는 절대 부르지 않는다.
   · 조회가 몇 초 걸려도 정확한 장소를 받아 온다 (같은 조회는 세션 내 재사용).
   ===================================================================== */
export const ROUTE_PLACE_CACHE = new Map();   // 조회 키 → 실제 장소 배열

// 목적지 이름만 보고 국내/해외를 가른다 (입력한 목적지가 여행 설정과 다를 수 있음)
export function krCityKeyOf(destRaw) {
  const d = String(destRaw || "").trim();
  if (!d) return "";
  const key = Object.keys(CITY_ROUTE_SPOTS).find(k => d.includes(k));
  if (key) return key;
  const city = KR_PLACES.find(p => p.k === "city" && (p.n === d || (p.a || []).some(a => a === d) || d.includes(p.n)));
  return city ? city.c : "";
}

export function routeDestIsDomestic(destRaw) {
  const d = String(destRaw || "").trim();
  if (d && krCityKeyOf(d)) return true;
  const geoKey = d ? Object.keys(CITY_GEO).find(k => d.includes(k)) : "";
  if (geoKey && !/^KR$/i.test(String(CITY_GEO[geoKey].country || "KR"))) return false;   // 도쿄·파리 등 해외 도시
  return isDomesticTripSafe();
}

// 목적지 중심 좌표 — 내장 도시 좌표 → 내장 지명 → (없으면) 지오코딩
export async function destinationAnchorOf(destRaw, cityKey) {
  const d = String(destRaw || "").trim();
  const geoKey = Object.keys(CITY_GEO).find(k => (cityKey && k === cityKey) || (d && d.includes(k)));
  if (geoKey) return { lat: CITY_GEO[geoKey].lat, lng: CITY_GEO[geoKey].lon, label: geoKey };
  const center = cityKey ? cityCenterOf(cityKey) : null;
  if (center) return { ...center, label: cityKey };
  const gz = d ? krGazetteerSearch(d, 1)[0] : null;
  if (gz && typeof gz.lat === "number") return { lat: gz.lat, lng: gz.lng, label: gz.name };
  try {
    const g = await geocodeByName(d);
    if (g && isFinite(g.lat) && isFinite(g.lng)) return { lat: g.lat, lng: g.lng, label: g.name || d };
  } catch (e) { /* 좌표를 못 찾음 */ }
  return null;
}

// 종류별 조회 계획 — 국내(카카오)와 해외(OSM)를 함께 적어 둔다
export const ROUTE_PLACE_KINDS = {
  food: {
    cat: "음식점", cost: 24000,
    kakaoCats: ["FD6"], kakaoKw: ["맛집", "식당"],
    osm: ['["amenity"~"^(restaurant|fast_food|food_court|bistro)$"]']
  },
  cafe: {
    cat: "카페", cost: 14000,
    kakaoCats: ["CE7"], kakaoKw: ["카페"],
    osm: ['["amenity"~"^(cafe|ice_cream)$"]', '["shop"="bakery"]']
  },
  bar: {
    cat: "술집", cost: 28000,
    kakaoCats: [], kakaoKw: ["술집", "바"],
    osm: ['["amenity"~"^(bar|pub|biergarten)$"]']
  },
  walk: {
    cat: "산책", cost: 0,
    kakaoCats: ["AT4"], kakaoKw: ["공원", "산책로"],
    osm: ['["leisure"~"^(park|garden|nature_reserve|beach_resort)$"]', '["tourism"="viewpoint"]']
  },
  sight: {
    cat: "관광", cost: 15000,
    kakaoCats: ["AT4", "CT1"], kakaoKw: [],
    osm: ['["tourism"~"^(attraction|museum|gallery|viewpoint|monument|zoo|aquarium|theme_park)$"]',
          '["historic"~"^(monument|memorial|castle|ruins)$"]']
  },
  indoorSight: {
    cat: "관광", cost: 15000,
    kakaoCats: ["CT1"], kakaoKw: ["박물관", "미술관", "전시관"],
    osm: ['["tourism"~"^(museum|gallery|aquarium)$"]', '["shop"~"^(mall|department_store)$"]']
  }
};

export function routePlaceDescShort(cat, extra) {
  return [cat, extra].filter(Boolean).join(" · ");
}

export function routePlaceIndoor(kind, name, shortCat) {
  if (kind === "food" || kind === "cafe" || kind === "bar" || kind === "indoorSight") return true;
  return INDOOR_SPOT_RE.test(`${name || ""} ${shortCat || ""}`) ? true : undefined;
}

export function dedupeRoutePlaces(list) {
  const seen = [];
  return (list || []).filter(row => {
    if (!row || !row.name) return false;
    const k = normPlaceQuery(row.name);
    if (!k) return false;
    const dup = seen.some(x =>
      x.key === k
      || ((x.key.includes(k) || k.includes(x.key)) && Math.abs(x.lat - row.lat) < 0.002 && Math.abs(x.lng - row.lng) < 0.002)
    );
    if (dup) return false;
    seen.push({ key: k, lat: row.lat, lng: row.lng });
    return true;
  });
}

// 🗺️ 카카오맵 주변 실제 장소 (국내 전용) — 카테고리·키워드를 거리순으로
export async function kakaoRoutePlaces(kind, lat, lng, opts = {}) {
  const meta = ROUTE_PLACE_KINDS[kind] || ROUTE_PLACE_KINDS.sight;
  if (!kakaoMapsApi()) return [];
  const radius = Math.max(200, Math.min(20000, Number(opts.radius) || 2000));
  const limit = Math.max(1, Math.min(15, Number(opts.limit) || 12));
  const loc = { lat, lng };
  const out = [], seen = new Set();
  const push = (doc, hint) => {
    const p = kakaoDocToPlace(doc, hint);
    if (!p || !p.name) return;
    const key = normPlaceQuery(p.name);
    if (!key || seen.has(key)) return;
    const fullCat = String(doc.category_name || "");
    // 키워드 검색('맛집' 등)은 카페·제과점도 섞여 오므로 종류에 맞는 업종만 남긴다
    const catOk = !fullCat ? true
      : kind === "cafe" ? /카페|커피|베이커리|제과|디저트|찻집|브런치/.test(fullCat)
        : kind === "bar" ? /술집|호프|이자카야|주점|펍|바(\s|$)/.test(fullCat)
          : kind === "food" ? (/음식점|한식|일식|중식|양식|분식|패스트푸드|국밥|고기|치킨|피자|해물|횟집|냉면|칼국수|돈까스|카츠|라멘|우동|스시|초밥|뷔페|정식|쌀국수|덮밥|닭요리|찜닭|돈부리|규동|이자카야/.test(fullCat)
            && !/카페|커피|디저트|제과|베이커리|아이스크림|간식|빵|도넛|음료|주스|찻집|호떡|붕어빵/.test(fullCat))
            : true;
    if (!catOk) return;
    seen.add(key);
    const addr = String(doc.road_address_name || doc.address_name || p.sub || "").trim();
    const shortCat = fullCat.split(">").pop().trim();
    out.push({
      name: p.name, lat: p.lat, lng: p.lng,
      cat: meta.cat, kind,
      cost: meta.cost,
      desc: routePlaceDescShort(shortCat || meta.cat, addr),
      address: addr,
      indoor: routePlaceIndoor(kind, p.name, shortCat),
      placeUrl: p.placeUrl || "",
      distanceM: isFinite(Number(doc.distance)) ? Number(doc.distance) : Math.round(haversineKm(lat, lng, p.lat, p.lng) * 1000),
      source: "카카오맵"
    });
  };
  const runs = [];
  (meta.kakaoCats || []).forEach(code => runs.push(["cat", code]));
  (meta.kakaoKw || []).forEach(kw => runs.push(["kw", kw]));
  for (const run of runs) {
    if (out.length >= limit * 2) break;
    const type = run[0], val = run[1];
    const docs = type === "cat"
      ? await kakaoCategorySearch(val, { location: loc, radius, sort: "distance", limit })
      : await kakaoKeywordSearch(val, { location: loc, radius, sort: "distance", limit });
    (docs || []).forEach(d => push(d, type === "kw" ? val : meta.cat));
  }
  // 카페·디저트가 많은 동네는 반경 안 식당이 적다 — 조금 넓게 한 번 더 받아 온다
  if (out.length < Math.min(6, limit) && (meta.kakaoCats || []).length) {
    const wider = await kakaoCategorySearch(meta.kakaoCats[0], {
      location: loc, radius: Math.min(20000, radius * 2), sort: "distance", limit: 15
    });
    (wider || []).forEach(d => push(d, meta.cat));
  }
  return out.sort((a, b) => a.distanceM - b.distanceM).slice(0, limit);
}

/* 🌐 OSM 묶음 조회 — 한 번의 Overpass 요청으로 그 동네의 식당·카페·술집·명소·공원을 모두 받는다
   · 예전엔 종류마다 따로 물어 하루에 6~10번 요청했고, 공용 미러가 막히면 식당이 통째로 비었다.
   · 이제는 하루 동선당 1회(대개 2~4초)만 묻고, 결과를 종류별로 나눠 쓴다. */
export const ROUTE_BUNDLE_CACHE = new Map();    // 'lat|lng|bucket' → 실제 장소
export const ROUTE_BUNDLE_PENDING = new Map();  // 같은 조회가 동시에 두 번 나가지 않게

export function bundleBucket(radius) {
  const r = Number(radius) || 2000;
  return r <= 2500 ? 2500 : r <= 6000 ? 6000 : 12000;
}

export function overpassRequest(ep, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    fetch(ep + "?data=" + encodeURIComponent(body), ctrl ? { signal: ctrl.signal } : undefined)
      .then(r => {
        if (!r || !r.ok) throw new Error("status " + (r && r.status));
        return r.json();
      })
      .then(data => {
        if (timer) clearTimeout(timer);
        resolve((data && data.elements) || []);
      })
      .catch(e => { if (timer) clearTimeout(timer); reject(e); });
  });
}

// 공용 미러는 수시로 429·5xx·타임아웃이 나고, 일부 미러(osm.ch 등)는 자기 지역 밖이면 '빈 결과'를 준다.
// → 큰 미러 두 곳을 먼저 동시에 묻고, 둘 다 막혔을 때만 나머지로 넘어간다.
//   '실제 결과가 있는 첫 응답'을 쓰고, 전부 비었을 때만 빈 배열로 끝낸다.
export function overpassWave(eps, body, timeoutMs) {
  return new Promise(resolve => {
    if (!eps.length) return resolve([]);
    let pending = eps.length, empty = null;
    eps.forEach(ep => overpassRequest(ep, body, timeoutMs)
      .then(list => {
        if (Array.isArray(list) && list.length) return resolve(list);
        if (!empty) empty = Array.isArray(list) ? list : [];
        if (--pending === 0) resolve(empty || []);
      })
      .catch(() => { if (--pending === 0) resolve(empty || []); }));
  });
}

export async function overpassElements(body, timeoutMs = 12000) {
  const eps = OVERPASS_ENDPOINTS.slice();
  if (!eps.length) return [];
  const first = await overpassWave(eps.slice(0, 2), body, timeoutMs);
  if (first.length) return first;
  const rest = eps.slice(2);
  if (!rest.length) return first;
  const second = await overpassWave(rest, body, Math.min(timeoutMs, 9000));
  return second.length ? second : first;
}

export const OSM_CAT_KO = {
  restaurant: "음식점", fast_food: "패스트푸드", food_court: "푸드코트", bistro: "비스트로", cafe: "카페",
  bakery: "베이커리", bar: "바", pub: "펍", biergarten: "비어가르텐", ice_cream: "아이스크림",
  museum: "박물관", gallery: "갤러리", aquarium: "아쿠아리움", attraction: "명소", viewpoint: "전망대",
  monument: "기념물", zoo: "동물원", theme_park: "테마파크", park: "공원", garden: "정원",
  nature_reserve: "자연보호구역", mall: "쇼핑몰", department_store: "백화점", castle: "성", ruins: "유적",
  memorial: "기념관"
};
export function osmCatKo(raw) {
  const key = String(raw || "").trim().toLowerCase();
  return OSM_CAT_KO[key] || String(raw || "");
}

export function osmElementName(tags) {
  const t = tags || {};
  return String(t["name:ko"] || t.name || t["name:en"] || "").trim();
}

// 묘지·다리·주차장처럼 여행 일정에 넣을 수 없는 OSM 잡음
export const OSM_JUNK_RE = /墓地|墓所|墓碑|納骨|橋梁|歩道橋|駐車場|パーキング|コインパーキング|トイレ|便所|公衆便所|Cemetery|Grave|Tomb|Bridge|Parking|Toilet|Restroom|Bus Stop|バス停/i;

// OSM 태그 → 앱의 장소 종류. 한 장소가 여러 종류에 걸릴 수 있다 (박물관 = 관광 + 실내 관광)
export function osmKindsOf(tags) {
  const t = tags || {};
  const kinds = [];
  const amen = String(t.amenity || "");
  const shop = String(t.shop || "");
  const tour = String(t.tourism || "");
  const hist = String(t.historic || "");
  const leisure = String(t.leisure || "");
  if (/^(restaurant|fast_food|food_court|bistro)$/.test(amen)) kinds.push("food");
  if (/^(cafe|ice_cream)$/.test(amen) || shop === "bakery") kinds.push("cafe");
  if (/^(bar|pub|biergarten)$/.test(amen)) kinds.push("bar");
  if (/^(attraction|viewpoint|monument|zoo|aquarium|theme_park)$/.test(tour)) kinds.push("sight");
  if (/^(museum|gallery)$/.test(tour)) kinds.push("sight", "indoorSight");
  if (/^(mall|department_store)$/.test(shop)) kinds.push("indoorSight");
  if (/^(park|garden|nature_reserve)$/.test(leisure) || tour === "viewpoint") kinds.push("walk");
  if (/^(castle|ruins|monument|memorial)$/.test(hist)) kinds.push("sight");
  return kinds;
}

export function ensureOsmBundle(lat, lng, radius) {
  const bucket = bundleBucket(radius);
  const key = `${lat.toFixed(3)}|${lng.toFixed(3)}|${bucket}`;
  if (ROUTE_BUNDLE_CACHE.has(key)) return Promise.resolve(ROUTE_BUNDLE_CACHE.get(key));
  if (ROUTE_BUNDLE_PENDING.has(key)) return ROUTE_BUNDLE_PENDING.get(key);
  const around = `(around:${bucket},${lat.toFixed(5)},${lng.toFixed(5)})`;
  const amen = '["amenity"~"^(restaurant|fast_food|food_court|bistro|cafe|ice_cream|bar|pub|biergarten)$"]["name"]';
  const shop = '["shop"~"^(bakery|mall|department_store)$"]["name"]';
  const tour = '["tourism"~"^(attraction|museum|gallery|viewpoint|monument|zoo|aquarium|theme_park)$"]["name"]';
  const hist = '["historic"~"^(castle|ruins|monument|memorial)$"]["name"]';
  const leisure = '["leisure"~"^(park|garden|nature_reserve)$"]["name"]';
  const body = `[out:json][timeout:22];`
    + `(node${amen}${around};way${amen}${around};);out center 90;`
    + `(node${shop}${around};way${shop}${around};);out center 30;`
    + `(node${tour}${around};way${tour}${around};);out center 90;`
    + `(node${hist}${around};way${hist}${around};);out center 30;`
    + `(node${leisure}${around};way${leisure}${around};);out center 40;`;
  const task = overpassElements(body, 15000).then(els => {
    const rows = [], seen = new Set();
    (els || []).forEach(el => {
      const tags = el.tags || {};
      const name = osmElementName(tags);
      const kinds = osmKindsOf(tags);
      const la = typeof el.lat === "number" ? el.lat : (el.center && el.center.lat);
      const ln = typeof el.lon === "number" ? el.lon : (el.center && el.center.lon);
      if (!name || !kinds.length || typeof la !== "number" || typeof ln !== "number") return;
      if (OSM_JUNK_RE.test(name)) return;
      const id = `${el.type || "n"}:${el.id || ""}`;
      const key2 = el.id ? id : `${normPlaceQuery(name)}@${la.toFixed(4)},${ln.toFixed(4)}`;
      if (seen.has(key2)) return;
      seen.add(key2);
      const street = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");
      const area = [tags["addr:city"], tags["addr:suburb"], street].filter(Boolean).join(" ");
      const rawCat = tags.cuisine
        ? String(tags.cuisine).split(";")[0].replace(/_/g, " ")
        : (tags.tourism || tags.amenity || tags.leisure || tags.shop || tags.historic || "");
      rows.push({
        name, lat: la, lng: ln, kinds,
        area, rawCat: String(rawCat),
        openingHours: String(tags.opening_hours || ""),
        notable: Boolean(tags.wikidata || tags.wikipedia),
        distanceM: Math.round(haversineKm(lat, lng, la, ln) * 1000)
      });
    });
    // 같은 상호가 반경 안에 여러 번 = 프랜차이즈. 현지 독립 식당·카페를 먼저 보여 준다.
    const nameCount = new Map();
    rows.forEach(r => {
      const k = normPlaceQuery(r.name);
      if (k) nameCount.set(k, (nameCount.get(k) || 0) + 1);
    });
    rows.forEach(r => { r.chain = (nameCount.get(normPlaceQuery(r.name)) || 0) >= 2; });
    ROUTE_BUNDLE_PENDING.delete(key);
    if (rows.length) ROUTE_BUNDLE_CACHE.set(key, rows);
    return rows;
  }).catch(() => { ROUTE_BUNDLE_PENDING.delete(key); return []; });
  ROUTE_BUNDLE_PENDING.set(key, task);
  return task;
}

// 🌐 OSM 주변 실제 장소 (해외 경로 · 국내는 카카오 실패 시 보조)
export async function osmRoutePlaces(kind, lat, lng, opts = {}) {
  const meta = ROUTE_PLACE_KINDS[kind] || ROUTE_PLACE_KINDS.sight;
  const radius = Math.max(300, Math.min(20000, Number(opts.radius) || 1500));
  const limit = Math.max(1, Math.min(30, Number(opts.limit) || 14));
  const bundle = await ensureOsmBundle(lat, lng, radius);
  const cap = Math.max(radius * 1.2, radius + 400);
  const rows = bundle
    .filter(r => r.kinds.includes(kind) && r.distanceM <= cap)
    .map(r => ({
      name: r.name, lat: r.lat, lng: r.lng,
      cat: meta.cat, kind, cost: meta.cost,
      desc: routePlaceDescShort(osmCatKo(r.rawCat) || meta.cat, r.area),
      address: r.area,
      indoor: routePlaceIndoor(kind, r.name, r.rawCat),
      openingHours: r.openingHours,
      notable: r.notable,
      chain: r.chain,
      distanceM: r.distanceM,
      source: "OpenStreetMap"
    }));
  // 명소는 위키데이터·위키백과가 있는 '알려진' 곳을 먼저 (묘지·다리 같은 잡음은 이미 걸러짐)
  if (kind === "sight" || kind === "indoorSight" || kind === "walk") {
    rows.sort((a, b) => (a.notable ? 0 : 1) - (b.notable ? 0 : 1) || a.distanceM - b.distanceM);
  } else {
    rows.sort((a, b) => (a.chain ? 1 : 0) - (b.chain ? 1 : 0) || a.distanceM - b.distanceM);
  }
  return rows.slice(0, limit);
}

// 🧭 Overpass가 모두 막혔을 때 — 위키백과 지리검색으로 실제 명소 이름을 찾는다
export async function wikiSightFallback(lat, lng, radius, limit, domestic) {
  const lang = domestic ? "ko" : "en";
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat}%7C${lng}&gsradius=${Math.round(radius)}&gslimit=50&gsnamespace=0&format=json&origin=*`;
    const r = await fetch(url);
    if (!r || !r.ok) return [];
    const d = await r.json();
    const skip = /(역|Station|駅|University|College|School|Institute|Academy|대학교|고등학교|중학교|초등학교|학교|Company|Corporation|Bank|은행|Embassy|대사관|Hospital|병원|Clinic|Office|Agency|청$|District|Ward|County|Province|Prefecture|Airport|공항|Line|노선|Route|로$|길$|동$|구$|면$|읍$|Deaf|Blind)/i;
    const rows = [];
    (d?.query?.geosearch || []).forEach(g => {
      const title = String(g.title || "").trim();
      if (!title || skip.test(title)) return;
      rows.push({
        name: title, lat: g.lat, lng: g.lon,
        cat: "관광", kind: "sight", cost: 15000,
        desc: routePlaceDescShort("관광", lang === "ko" ? "위키백과 지리검색" : "Wikipedia"),
        address: "", indoor: routePlaceIndoor("sight", title, ""),
        distanceM: Math.round(Number(g.dist) || haversineKm(lat, lng, g.lat, g.lon) * 1000),
        source: "위키백과"
      });
    });
    return rows.sort((a, b) => a.distanceM - b.distanceM).slice(0, limit);
  } catch (e) { return []; }
}

// 🧭 마지막 보조 — Nominatim의 'restaurants in 도시' 같은 문구 검색 (실제 상호가 나온다)
export async function nominatimPoiFallback(kind, destName, lat, lng, limit, radius) {
  const meta = ROUTE_PLACE_KINDS[kind] || ROUTE_PLACE_KINDS.sight;
  const phrase = {
    food: ["restaurants"], cafe: ["cafes", "bakeries"], bar: ["bars"],
    walk: ["parks"], sight: ["attractions"], indoorSight: ["museums", "galleries"]
  }[kind] || ["attractions"];
  const allow = {
    food: /restaurant|fast_food|food_court/,
    cafe: /cafe|bakery|ice_cream/,
    bar: /bar|pub|nightclub/,
    walk: /park|garden|viewpoint|nature_reserve/,
    sight: /attraction|museum|gallery|viewpoint|monument|zoo|aquarium|theme_park|castle/,
    indoorSight: /museum|gallery|aquarium|mall|department_store/
  }[kind] || /.*/;
  const place = String(destName || "").trim();
  if (!place) return [];
  const rows = [], seen = new Set();
  for (const ph of phrase) {
    const queries = [`${ph} in ${place}`, `${ph} ${place}`];
    for (const q of queries) {
      if (rows.length >= (limit || 10)) break;
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&extratags=1&accept-language=ko&limit=${Math.min(20, (limit || 10) + 6)}&q=${encodeURIComponent(q)}`;
        const r = await fetch(url);
        if (!r || !r.ok) continue;
        const arr = await r.json();
        (Array.isArray(arr) ? arr : []).forEach(p => {
          if (!allow.test(`${p.class || ""} ${p.type || ""}`)) return;
          const la = parseFloat(p.lat), ln = parseFloat(p.lon);
          const name = String(p.name || String(p.display_name || "").split(",")[0] || "").trim();
          if (!name || isNaN(la) || isNaN(ln)) return;
          const key = normPlaceQuery(name);
          if (!key || seen.has(key)) return;
          // 목적지에서 너무 먼 결과(다른 나라 동명 상호)는 버린다
          const distM = Math.round(haversineKm(lat, lng, la, ln) * 1000);
          const maxM = Math.max(15000, (Number(radius) || 1500) * 5);
          if (distM > maxM) return;
          seen.add(key);
          const ad = p.address || {};
          const area = [ad.city || ad.town || ad.village, ad.suburb || ad.borough, ad.road].filter(Boolean).join(" ");
          rows.push({
            name, lat: la, lng: ln,
            cat: meta.cat, kind, cost: meta.cost,
            desc: routePlaceDescShort(String(p.type || meta.cat), area),
            address: area,
            indoor: routePlaceIndoor(kind, name, String(p.type || "")),
            openingHours: String(p.extratags?.opening_hours || ""),
            distanceM: distM,
            source: "Nominatim"
          });
        });
      } catch (e) { /* 다음 문구 */ }
    }
  }
  return rows.sort((a, b) => a.distanceM - b.distanceM).slice(0, limit || 10);
}

// 국내·해외 공통 진입점 — 국내는 카카오, 해외는 OSM. 결과는 실제 상호·좌표만.
export async function fetchRoutePlaces(kind, lat, lng, opts = {}) {
  if (typeof lat !== "number" || typeof lng !== "number" || !isFinite(lat) || !isFinite(lng)) return [];
  const domestic = opts.domestic !== undefined ? opts.domestic : isDomesticTripSafe();
  const radius = Math.round(Number(opts.radius) || (domestic ? 2500 : 1500));
  const limit = Math.max(1, Math.min(30, Number(opts.limit) || 14));
  const cacheKey = [domestic ? "kr" : "intl", kind, lat.toFixed(3), lng.toFixed(3), radius, limit].join("|");
  if (ROUTE_PLACE_CACHE.has(cacheKey)) return ROUTE_PLACE_CACHE.get(cacheKey).slice();

  let rows = [];
  if (domestic && kakaoMapsApi()) {
    try { rows = await kakaoRoutePlaces(kind, lat, lng, { radius, limit }); } catch (e) { rows = []; }
  }
  if (!rows.length) rows = await osmRoutePlaces(kind, lat, lng, { radius, limit });
  if (!rows.length && (kind === "sight" || kind === "indoorSight" || kind === "walk")) {
    rows = await wikiSightFallback(lat, lng, Math.max(1000, radius), limit, domestic);
  }
  if (!rows.length) rows = await nominatimPoiFallback(kind, opts.destName, lat, lng, limit, radius);
  if (opts.indoorOnly) rows = rows.filter(r => spotIndoorInfo(r).indoor && !spotIndoorInfo(r).outdoor);
  rows = dedupeRoutePlaces(rows).slice(0, limit);
  if (rows.length) ROUTE_PLACE_CACHE.set(cacheKey, rows);
  return rows.slice();
}

/* 🏛️ 위키백과 지리검색 — OSM만 쓰면 '동네 자료관'이 먼저 나온다.
   문서가 있는(=알려진) 명소를 함께 받아 앞세우고, 한국어 문서 제목이 있으면 그 이름으로 보여 준다. */
export const ROUTE_WIKI_CACHE = new Map();
export const WIKI_JUNK_RE = /(역$|駅$|Station|School|学校|大學|大学|University|College|Institute|Academy|Company|株式会社|Bank|銀行|은행|Embassy|대사관|Hospital|病院|병원|Clinic|Line$|路線|노선|District|Airport|空港|공항|Office|회사|財団|Group$|Holdings)/i;

export async function fetchWikiLandmarks(lat, lng, radius) {
  if (typeof lat !== "number" || typeof lng !== "number") return [];
  const key = `${lat.toFixed(3)}|${lng.toFixed(3)}|${Math.round(radius)}`;
  if (ROUTE_WIKI_CACHE.has(key)) return ROUTE_WIKI_CACHE.get(key);
  const raw = [];
  for (const lang of ["ko", "en"]) {
    try {
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${lat}%7C${lng}&gsradius=${Math.round(radius)}&gslimit=50&gsnamespace=0&format=json&origin=*`;
      const r = await fetch(url);
      if (!r || !r.ok) continue;
      const d = await r.json();
      (d?.query?.geosearch || []).forEach(g => {
        const title = String(g.title || "").trim();
        const la = Number(g.lat), ln = Number(g.lon);
        if (!title || WIKI_JUNK_RE.test(title) || !isFinite(la) || !isFinite(ln)) return;
        raw.push({ name: title, lat: la, lng: ln, distanceM: Math.round(Number(g.dist) || 0), lang });
      });
    } catch (e) { /* 위키백과가 막히면 OSM 결과만 쓴다 */ }
    if (raw.filter(x => x.lang === "ko").length >= 12) break;   // 한국어 문서가 충분하면 영어 조회는 생략
  }
  // 같은 자리의 한국어·영어 문서는 하나만 (한국어 우선)
  const rows = [];
  raw.forEach(x => {
    if (rows.some(y => haversineKm(y.lat, y.lng, x.lat, x.lng) < 0.15)) return;
    rows.push(x);
  });
  const out = rows.map(x => ({ name: x.name, lat: x.lat, lng: x.lng, distanceM: x.distanceM }));
  if (out.length) ROUTE_WIKI_CACHE.set(key, out);
  return out;
}

// OSM 이름이 일본어·영어여도 한국어 위키 문서가 있으면 한국어 이름으로
export function preferKoreanName(osmName, wikiName) {
  const a = String(osmName || "").trim(), b = String(wikiName || "").trim();
  if (!b) return a;
  if (/[가-힣]/.test(a)) return a;
  if (/[가-힣]/.test(b)) return b;
  return a;
}

// OSM 명소 + 위키백과 명소를 합친다 (같은 곳은 하나로, 알려진 곳을 앞으로)
export function mergeWikiLandmarks(osmRows, wikiRows) {
  const used = new Set();
  const out = (osmRows || []).map(r => {
    const near = (wikiRows || []).find(w => haversineKm(r.lat, r.lng, w.lat, w.lng) <= 0.3);
    if (!near) return r;
    used.add(near);
    return { ...r, name: preferKoreanName(r.name, near.name), famous: true, wikiTitle: near.name };
  });
  (wikiRows || []).forEach(w => {
    if (used.has(w)) return;
    out.push({
      name: w.name, lat: w.lat, lng: w.lng,
      cat: "관광", kind: "sight", cost: 15000,
      desc: "위키백과 · 알려진 명소",
      address: "",
      indoor: routePlaceIndoor("sight", w.name, ""),
      distanceM: Math.round(Number(w.distanceM) || 0),
      source: "위키백과", famous: true
    });
  });
  out.sort((a, b) => (b.famous ? 1 : 0) - (a.famous ? 1 : 0)
    || (b.notable ? 1 : 0) - (a.notable ? 1 : 0)
    || (a.distanceM || 0) - (b.distanceM || 0));
  return dedupeRoutePlaces(out);
}

// 여행지 중심에서 관광 후보를 넉넉히 (실내 모드면 박물관·미술관·전시·쇼핑몰 위주)
export async function fetchRouteSights(destRaw, center, domestic, weatherOn, opts = {}) {
  if (!center || typeof center.lat !== "number") return [];
  const radius = Math.round(Number(opts.radius) || (domestic ? 7000 : 3500));
  const limit = Math.max(6, Number(opts.limit) || 18);
  const kinds = weatherOn ? ["indoorSight"] : ["sight", "walk"];
  const out = [];
  for (const kind of kinds) {
    const list = await fetchRoutePlaces(kind, center.lat, center.lng, {
      domestic, radius, limit, destName: destRaw, indoorOnly: weatherOn
    });
    list.forEach(r => out.push(r));
    if (out.length >= limit * 2) break;
  }
  if (weatherOn && out.length < 6) {
    const more = await osmRoutePlaces("indoorSight", center.lat, center.lng, { radius: Math.round(radius * 1.6), limit });
    more.forEach(r => out.push(r));
  }
  const merged = dedupeRoutePlaces(out);
  if (weatherOn) return merged.filter(r => spotIndoorInfo(r).indoor);
  // 🏛️ 해외는 위키백과에 문서가 있는 알려진 명소를 앞세운다 (실내 모드에서는 OSM의 박물관·전시 위주 유지)
  if (!domestic) {
    try {
      const wiki = await fetchWikiLandmarks(center.lat, center.lng, Math.max(radius * 1.5, 4000));
      if (wiki.length) return mergeWikiLandmarks(merged, wiki);
    } catch (e) { /* 위키백과 실패 → OSM 결과만 */ }
  }
  return merged;
}

// 그날 동선(앵커) 주변의 실제 식당·카페 후보 — 내장 큐레이션 + 실제 API 결과
export async function buildRouteMealPoolsForDay(destRaw, cityKey, anchors, domestic, weatherOn) {
  const base = routeMealSpotPools(destRaw, cityKey);
  const foods = base.foods.slice(), cafes = base.cafes.slice();
  const seenNames = () => [...foods, ...cafes].map(x => normPlaceQuery(x.name)).filter(Boolean);
  const addRow = (arr, row) => {
    if (!row || !row.name) return;
    const k = normPlaceQuery(row.name);
    if (!k) return;
    if (seenNames().some(n => n === k || n.includes(k) || k.includes(n))) return;
    arr.push(row);
  };
  const centers = [];
  (anchors || []).forEach(a => {
    if (!a || typeof a.lat !== "number" || typeof a.lng !== "number") return;
    if (centers.some(c => haversineKm(c.lat, c.lng, a.lat, a.lng) < 2.5)) return;   // 가까운 앵커는 한 번만 조회
    centers.push({ lat: a.lat, lng: a.lng });
  });
  const list = centers.slice(0, 2);
  if (!list.length) return { foods, cafes };
  const radius = domestic ? 2200 : 1400;
  const tasks = [];
  list.forEach(c => {
    tasks.push(fetchRoutePlaces("food", c.lat, c.lng, { domestic, radius, limit: 15, destName: destRaw })
      .then(rows => ({ kind: "food", rows })).catch(() => ({ kind: "food", rows: [] })));
    tasks.push(fetchRoutePlaces("cafe", c.lat, c.lng, { domestic, radius, limit: 12, destName: destRaw })
      .then(rows => ({ kind: "cafe", rows })).catch(() => ({ kind: "cafe", rows: [] })));
  });
  const results = await Promise.all(tasks);
  results.forEach(r => (r.rows || []).forEach(row => addRow(r.kind === "cafe" ? cafes : foods, row)));
  return { foods, cafes };
}

// 하루의 슬롯 순서와 체류 시간 (스타일에 따라 강도만 조절)
export function routeDayPlanShape(dayIndex, totalDays, styleKey) {
  const relaxed = styleKey === "relaxed";
  const first = totalDays > 1 && dayIndex === 0;
  const last = totalDays > 1 && dayIndex === totalDays - 1;
  let kinds;
  if (totalDays === 1) kinds = ["sight", "lunch", "cafe", "sight", "dinner"];
  else if (first) kinds = ["lunch", "cafe", "sight", "dinner"];
  else if (last) kinds = ["sight", "lunch", "cafe", "dinner"];
  else kinds = ["sight", "lunch", "cafe", "sight", "dinner"];
  return {
    kinds, first, last,
    sightMin: relaxed ? 110 : 95,
    lunchMin: relaxed ? 90 : 80,
    cafeMin: relaxed ? 85 : 70,
    dinnerMin: relaxed ? 85 : 80,
    gap: relaxed ? 25 : 20
  };
}

// 그날 관광 슬롯 수 — 첫날·귀가일은 1곳, 중간 날은 2곳(여유 코스는 1곳)
export function routeSightSlotsFor(dayIndex, totalDays, styleKey) {
  const relaxed = styleKey === "relaxed";
  if (totalDays === 1) return relaxed ? 1 : 2;
  if (dayIndex === 0) return totalDays === 2 && !relaxed ? 2 : 1;
  if (dayIndex === totalDays - 1) return 1;
  return relaxed ? 1 : 2;
}

// 시간표: 앞 일정의 체류+이동 여유로 다음 시각을 잡고, 식사·카페 시간대는 지킨다
export function routeScheduleTimes(shape, sightCount) {
  const kinds = shape.kinds.slice();
  const base = kinds.filter(k => k === "sight").length;
  const extra = Math.max(0, (sightCount || 0) - base);
  if (extra) {
    const at = kinds.lastIndexOf("dinner");
    kinds.splice(at < 0 ? kinds.length : at, 0, ...Array(extra).fill("sight"));
  }
  const rows = [];
  let clock = shape.first ? 11 * 60 + 40 : 10 * 60;
  kinds.forEach(kind => {
    if (kind === "lunch") clock = Math.max(clock, 12 * 60);
    if (kind === "cafe") clock = Math.max(clock, 13 * 60 + 20);
    if (kind === "dinner") {
      if (shape.last) {
        // 귀가일 저녁은 16~17시 마무리에 맞춰 이른 저녁으로 (이미 늦었으면 그대로)
        if (clock <= 15 * 60 + 40) clock = Math.max(clock, 15 * 60);
      } else {
        clock = Math.max(clock, 18 * 60);
      }
    }
    const min = kind === "lunch" ? shape.lunchMin
      : kind === "cafe" ? shape.cafeMin
        : kind === "dinner" ? (shape.last ? Math.min(shape.dinnerMin, 70) : shape.dinnerMin)
          : shape.sightMin;
    rows.push({ kind, time: routeMinToTime(clock), min });
    clock += min + (kind === "lunch" ? 10 : kind === "dinner" ? 0 : shape.gap);
  });
  return rows;
}

// 하루 관광 순서: 먼저 고른 곳에서 가까운 순서로 (지그재그 이동 줄이기)
export function orderSightsNearest(sights) {
  const rows = (sights || []).filter(Boolean);
  if (rows.length < 3) return rows;
  const out = [rows.shift()];
  while (rows.length) {
    const last = out[out.length - 1];
    let bi = 0, bd = Infinity;
    rows.forEach((row, idx) => {
      const d = (last.lat && row.lat) ? haversineKm(last.lat, last.lng, row.lat, row.lng) : 999;
      if (d < bd) { bd = d; bi = idx; }
    });
    out.push(rows.splice(bi, 1)[0]);
  }
  return out;
}

export function routeMoveBetween(prevRow, row) {
  if (!prevRow) return { moveMode: "일정 시작", moveMin: 0 };
  if (prevRow.lat && prevRow.lng && row.lat && row.lng) {
    const km = haversineKm(prevRow.lat, prevRow.lng, row.lat, row.lng);
    if (km <= 1.2) {
      const w = Math.min(25, Math.max(7, Math.round(km * 15)));
      return { moveMode: `도보 약 ${w}분`, moveMin: w };
    }
    const mins = Math.min(45, Math.max(15, Math.round(km * 2.2) + 8));
    return { moveMode: `대중교통·택시 약 ${mins}분 (${km.toFixed(1)}km)`, moveMin: mins };
  }
  return { moveMode: "이동 약 15분", moveMin: 15 };
}

// 하루 일정 조립 — 관광/점심/식후 카페/저녁을 순서대로, 체류·이동 여유 포함
export function buildPacedDayItems(opts) {
  const { day, dayIndex, totalDays, styleKey, sights, takeMeal, weatherOn, sourceBadge } = opts;
  const shape = routeDayPlanShape(dayIndex, totalDays, styleKey);
  const queue = (sights || []).slice();
  const slots = routeScheduleTimes(shape, queue.length);
  const items = [];
  let prevRow = null;
  slots.forEach((slot, i) => {
    let row = null, label = "", badges = [];
    if (slot.kind === "lunch") {
      row = takeMeal("food", prevRow, day.day); label = "🍽️ 점심";
    } else if (slot.kind === "cafe") {
      row = takeMeal("cafe", prevRow, day.day); label = "☕ 식후 카페";
    } else if (slot.kind === "dinner") {
      row = takeMeal("food", prevRow, day.day); label = shape.last ? "🍽️ 이른 저녁 (귀가 전)" : "🍽️ 저녁";
    } else {
      row = queue.shift();
    }
    if (!row) return;
    const move = routeMoveBetween(prevRow, row);
    if (slot.kind === "sight") {
      badges = row.must ? (row.cat && row.cat !== "필수" ? ["📌 필수", row.cat] : ["📌 필수"]) : [row.cat || "관광"];
      if (row.holidayNote) badges.push(row.holidayNote);
    } else {
      badges = [label];
    }
    if (weatherOn && spotIndoorInfo(row).indoor) badges.push("🏠 실내");
    if (sourceBadge) badges.push(sourceBadge);
    items.push({
      id: `ai-${Date.now()}-${day.day}-${i}`,
      time: slot.time,
      place: row.name,
      stay: `체류 ${slot.min}분`,
      stayMin: slot.min,
      moveMode: move.moveMode,
      moveMin: move.moveMin,
      moveCost: 0,
      costTotal: row.cost || 0,
      badges,
      lat: row.lat,
      lng: row.lng,
      indoor: spotIndoorInfo(row).indoor === true,
      mapUrl: opts.mapDomestic === false ? googleMapSearchUrl(row.name, row.lat, row.lng) : mapSearchUrl(row.name, row.lat, row.lng),
      memo: row.desc || ""
    });
    prevRow = row;
  });
  return items;
}

export function routePaceNoteHtml() {
  return `<div class="card" style="font-size:12px;font-weight:700;color:var(--ocean-dark);background:var(--ocean-soft);line-height:1.6;">🗓️ 하루는 <b>점심 → ☕ 식후 카페 → 관광 → 저녁</b> 흐름으로 짰어요. 순서(1·2·3…)만 보고 그때그때 움직이면 돼요 — 체류 시간은 정해 두지 않았어요. 첫날은 도착 시간을 고려해 점심부터, 마지막 날은 저녁 전에 마무리해요.</div>`;
}

export async function generateNewRoute() {
  const destRaw = document.getElementById("route-dest").value.trim() || "부산";
  const startStr = document.getElementById("route-start").value;
  const endStr = document.getElementById("route-end").value;
  if (!startStr || !endStr || endStr < startStr) return alert("여행 시작일과 종료일을 올바르게 입력해 주세요.");

  const resBox = document.getElementById("route-results");
  const prog = (msg) => {
    if (!resBox) return;
    resBox.innerHTML = `<div class="card" id="route-progress" style="text-align:center;color:var(--muted);padding:18px;font-size:13px;line-height:1.7;">${msg}</div>`;
  };
  prog(`🗺️ '${destRaw}' 맞춤 루트를 준비하고 있어요...`);

  const domestic = routeDestIsDomestic(destRaw);
  const weatherOn = recWeatherOn();
  const cityKey = krCityKeyOf(destRaw) || (domestic ? tripCityKey() : "");
  const styleKey = routeStyleKey || "balanced";
  const warnings = [];

  // 1) 내장 큐레이션 후보 (국내 도시)
  let pool = [];
  if (cityKey) {
    pool = [...(CITY_ROUTE_SPOTS[cityKey] || [])];
    KR_PLACES.filter(p => p.c === cityKey && /attraction|nature|area/.test(p.k)).forEach(p => {
      const nk = normPlaceQuery(p.n);
      if (pool.some(x => normPlaceQuery(x.name) === nk)) return;
      pool.push({
        name: p.n,
        cat: p.k === "area" ? "산책" : "관광",
        lat: p.lat, lng: p.lng,
        cost: 0, stay: "체류 60분",
        // 지명 DB의 nature·area는 야외 명소다 — 실내 모드에서 걸러지도록 표시
        indoor: (p.k === "nature" || p.k === "area") ? false : undefined,
        desc: [p.n, p.s].filter(Boolean).join(" · ")
      });
    });
  }

  // 2) 실제 명소 — 목적지 중심에서 카카오(국내)/OSM(해외)로 조회 (몇 초 걸려도 정확하게)
  const center = await destinationAnchorOf(destRaw, cityKey);
  prog(`🏛️ '${destRaw}'의 실제 명소·전시관을 찾고 있어요...`);
  const liveSights = center ? await fetchRouteSights(destRaw, center, domestic, weatherOn) : [];
  const poolKeys = new Set(pool.map(p => normPlaceQuery(p.name)));
  const addPoolSpot = (row) => {
    if (!row || !row.name) return false;
    const k = normPlaceQuery(row.name);
    if (!k || poolKeys.has(k)) return false;
    poolKeys.add(k);
    pool.push(row);
    return true;
  };
  liveSights.forEach(addPoolSpot);
  if (!center) warnings.push(`'${destRaw}'의 위치를 찾지 못해 실제 장소를 불러오지 못했어요. 목적지를 도시 이름으로 다시 입력해 주세요.`);

  // 3) 🌡️ 실내 모드 필터 + 스타일 정렬
  if (weatherOn) {
    pool = recWeatherFilterSpots(pool);
    if (pool.length < 6 && cityKey) {
      curatedSpotsForCity(cityKey).forEach(s => {
        if (spotIsOutdoor(s)) return;
        const k = normPlaceQuery(s.name);
        if (!k || pool.some(p => normPlaceQuery(p.name) === k)) return;
        pool.push({
          name: s.name,
          cat: s.purpose === "카페" ? "카페" : s.purpose === "음식점" ? "음식점" : "관광",
          lat: s.lat, lng: s.lng,
          cost: s.purpose === "카페" ? 14000 : s.purpose === "음식점" ? 26000 : 0,
          stay: "체류 60분",
          desc: s.desc || "실내 추천 장소"
        });
      });
    }
  }
  const styleRank = {
    balanced: null,
    ocean: { "관광": 0, "카페": 1, "음식점": 2 },
    food: { "음식점": 0, "카페": 1, "관광": 2 },
    landmark: { "관광": 0, "음식점": 1, "카페": 2 },
    citynight: { "관광": 0, "카페": 1, "음식점": 2 },
    nature: { "관광": 0, "카페": 1, "음식점": 2 },
    shopping: { "관광": 0, "음식점": 1, "카페": 2 },
    beach: { "관광": 0, "카페": 1, "음식점": 2 }
  }[styleKey];
  const styleKeywords = {
    ocean: /오션|바다|해변|해수욕|비치|야경|전망/,
    beach: /해변|해수욕|비치|바다|해안|서핑/,
    landmark: /궁|유적|사찰|랜드마크|타워|박물관|미술관|고분|성당|광장|사찰|신사/,
    citynight: /야경|전망|타워|스카이|루프탑|야시장|야경/,
    nature: /공원|산책|숲|호수|정원|둘레길|해변|산책/,
    shopping: /쇼핑|시장|거리|아울렛|백화점|핫플|소품|편집샵/,
    food: /맛집|국밥|피자|떡볶이|분식|식당|시장|먹방/
  };
  const kw = styleKeywords[styleKey];
  if (kw) {
    pool = pool
      .map((p, i) => ({ p, i }))
      .sort((a, b) => {
        const sa = kw.test(a.p.name + " " + (a.p.desc || "")) ? 0 : 1;
        const sb = kw.test(b.p.name + " " + (b.p.desc || "")) ? 0 : 1;
        return sa - sb || a.i - b.i;
      })
      .map((x) => x.p);
  } else if (styleRank) {
    pool = pool
      .map((p, i) => ({ p, i }))
      .sort((a, b) => (styleRank[a.p.cat] ?? 3) - (styleRank[b.p.cat] ?? 3) || a.i - b.i)
      .map((x) => x.p);
  }
  // 실내 모드에서는 스타일을 고른 뒤에도 실내 장소를 먼저 배치한다
  if (weatherOn) {
    pool = pool
      .map((p, i) => ({ p, i, indoor: spotIndoorInfo(p).indoor ? 0 : 1 }))
      .sort((a, b) => a.indoor - b.indoor || a.i - b.i)
      .map((x) => x.p);
  }

  // 🍽️ 관광 후보와 식사·카페 후보를 나눈다 (같은 곳을 식사 자리에 다시 넣지 않는다)
  let sightPool = pool.filter(p => !isCafeSpot(p) && !isFoodSpot(p));
  if (sightPool.length < 3) sightPool = pool.filter(p => !isCafeSpot(p));
  if (sightPool.length < 3) sightPool = pool.slice();

  const days = buildDateRangeDays(startStr, endStr, destRaw);
  const registry = makeRouteNameRegistry();
  const chosenSightCoords = [];   // 같은 건물·같은 명소가 두 번 들어가지 않게 (이름만으로는 못 거른다)
  let cursor = 0;
  const takeSight = () => {
    while (cursor < sightPool.length) {
      const cand = sightPool[cursor++];
      if (!cand || registry.has(cand.name)) continue;
      if (typeof cand.lat === "number" && chosenSightCoords.some(c => haversineKm(c.lat, c.lng, cand.lat, cand.lng) < 0.2)) continue;
      if (typeof cand.lat === "number") chosenSightCoords.push({ lat: cand.lat, lng: cand.lng });
      registry.add(cand.name);
      return cand;
    }
    // 내장 지명 DB의 명소로 한 번 더 채운다 (국내 도시만)
    const spare = cityKey
      ? KR_PLACES.find(p => p.c === cityKey && !registry.has(p.n) && /attraction|nature|area/.test(p.k))
      : null;
    if (spare) {
      registry.add(spare.n);
      return { name: spare.n, cat: spare.k === "area" ? "산책" : "관광", lat: spare.lat, lng: spare.lng, cost: 0, desc: spare.s || "" };
    }
    // 실제 후보가 없으면 그날 관광 수를 줄인다 — 가짜 이름은 만들지 않는다
    return null;
  };

  for (let di = 0; di < days.length; di++) {
    const d = days[di];
    const want = routeSightSlotsFor(di, days.length, styleKey);
    const sights = [];
    for (let i = 0; i < want; i++) {
      const s = takeSight();
      if (!s) break;
      sights.push(s);
    }
    let orderedSights = orderSightsNearest(sights);

    // 그날 첫 장소 주변에 실제 명소가 더 있으면 채운다 (하루가 비지 않게)
    let guard = 0;
    while (orderedSights.length < want && guard++ < 2) {
      const a = orderedSights.find(x => typeof x?.lat === "number") || (center ? { ...center } : null);
      if (!a) break;
      const more = await fetchRoutePlaces(weatherOn ? "indoorSight" : "sight", a.lat, a.lng, {
        domestic, radius: domestic ? 5000 : 2500, limit: 14, destName: destRaw, indoorOnly: weatherOn
      });
      const fresh = more.find(r => !registry.has(r.name) && (!weatherOn || spotIndoorInfo(r).indoor));
      if (!fresh) break;
      registry.add(fresh.name);
      sights.push(fresh);
      orderedSights = orderSightsNearest(sights);
    }

    prog(`🍽️ '${destRaw}' 실제 맛집·카페를 찾고 있어요... (${di + 1}/${days.length}일차)`);
    const anchors = [...orderedSights, ...(di > 0 ? (days[di - 1].items || []).slice(-1) : [])]
      .filter(x => x && typeof x.lat === "number" && typeof x.lng === "number");
    const mealPools = await buildRouteMealPoolsForDay(destRaw, cityKey, anchors, domestic, weatherOn);
    const takeMeal = makeRouteMealPicker(mealPools, destRaw, weatherOn, registry);
    d.items = buildPacedDayItems({
      day: d, dayIndex: di, totalDays: days.length, styleKey,
      sights: orderedSights, takeMeal, weatherOn, sourceBadge: "AI 루트", mapDomestic: domestic
    });

    const badges = d.items.map(it => (it.badges || []).join(" "));
    const missing = [];
    if (!badges.some(t => /점심/.test(t))) missing.push("점심");
    if (!badges.some(t => /식후 카페/.test(t))) missing.push("카페");
    if (!badges.some(t => /저녁/.test(t))) missing.push("저녁");
    if (missing.length) warnings.push(`${d.label}: 실제 장소를 찾지 못해 ${missing.join("·")} 자리를 비웠어요. 지도에서 직접 골라 주세요.`);
  }

  // 실제 장소를 하나도 못 찾았으면 빈 카드 대신 이유를 알려 준다
  if (days.every(d => !(d.items || []).length)) {
    window._generatedRoutePlan = null;
    resBox.innerHTML = `<div class="card" style="font-size:12.5px;line-height:1.7;">😢 '${escapeAttr(destRaw)}'의 실제 장소를 불러오지 못했어요. 네트워크를 확인한 뒤 다시 시도하거나, 목적지를 도시 이름으로 입력해 주세요.</div>`;
    return;
  }

  window._generatedRoutePlan = { dest: destRaw, startDate: startStr, endDate: endStr, days, weather: recWeatherMode };
  const routeWeatherNote = recWeatherOn()
    ? `<div class="card" style="font-size:12px;font-weight:700;color:var(--ocean-dark);background:var(--ocean-soft);line-height:1.55;">${recWeatherLabel()} 대비 실내·냉난방 위주로 짰어요 — 한강공원·해수욕장·야외 산책로는 뺐어요.</div>`
    : "";
  const sourceNote = `<div class="card" style="font-size:11.5px;font-weight:700;color:var(--ocean-dark);background:var(--ocean-soft);line-height:1.55;">${domestic ? "🗺️ 카카오맵" : "🌐 OpenStreetMap"}에서 찾은 실제 장소 ${days.reduce((n, d) => n + d.items.length, 0)}곳으로 짰어요 · 영업일은 방문 전에 한 번 더 확인해 주세요.</div>`;
  const warnNote = warnings.length
    ? `<div class="card" style="background:var(--warn-bg);border-color:#fde68a;font-size:12px;line-height:1.55;">${warnings.map(w => escapeAttr(w)).join("<br>")}</div>`
    : "";
  resBox.innerHTML = routePaceNoteHtml() + routeWeatherNote + sourceNote + warnNote + days.map(d => `
        <div class="card">
          <div style="font-weight:800;font-size:14px;color:var(--ocean-dark);margin-bottom:6px;">📅 ${d.label} · ${d.date}</div>
          ${d.items.map((it, idx) => `
            <div style="display:flex;gap:8px;align-items:center;padding:5px 0;border-bottom:1px dashed var(--border);font-size:12.5px;">
              ${photoSlotHtml(photoSubjectOf(it) || it.place, photoRegionOfDay(d), "sm", tlTimeCat(it))}
              <div style="flex:1;min-width:0;display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <div style="display:flex;align-items:center;gap:5px;min-width:0;"><span class="tl-time tt-${tlTimeCat(it)} tl-stop-num" style="flex:0 0 auto;">${idx + 1}</span> <span style="min-width:0;">${escapeHtmlText(it.place || "")}</span> ${(it.badges || []).some(b => /점심|식후 카페|저녁/.test(String(b)))
              ? `<span style="font-size:10px;font-weight:800;color:var(--ocean-dark);background:var(--ocean-soft);padding:1px 5px;border-radius:999px;flex:0 0 auto;">${String((it.badges || []).map(String).find(b => /점심|식후 카페|저녁/.test(b)) || "").replace(/^[^가-힣A-Za-z0-9]+/, "").trim()}</span>` : ""}</div>
                <div style="font-weight:700;color:var(--ocean-dark);flex:0 0 auto;">${it.costTotal ? fmt(it.costTotal) : "무료"}</div>
              </div>
            </div>
          `).join("")}
        </div>
      `).join("") + `
        <button class="btn btn-primary" style="width:100%;margin-bottom:12px;" onclick="applyGeneratedRoute()">🗓️ 이 루트로 내 일정 채우기</button>
      `;
  try { hydratePlacePhotos(resBox); } catch (e) { console.warn(e); }
}

export function applyGeneratedRoute() {
  const plan = window._generatedRoutePlan;
  if (!plan) return;
  if (state.days.some(d => (d.items || []).length > 0)) {
    if (!confirm(`현재 일정을 '${plan.dest}' 추천 루트(${plan.days.length}일)로 교체할까요?`)) return;
  }
  state.meta.destination = plan.dest;
  state.meta.startDate = plan.startDate;
  state.meta.endDate = plan.endDate;
  state.days = plan.days;
  applyAutoBookingBadgesToDays();
  currentDay = 1;
  const alertNotes = [];
  state.days.forEach(d => (d.items || []).forEach(it => {
    const r = autoAlertForItem(d, it);
    if (r) alertNotes.push(r);
  }));
  saveState();
  document.querySelector('.nav-btn[data-tab="timeline"]')?.click();
  alert(`${plan.dest} ${plan.days.length}일 추천 루트를 일정에 적용했어요!${autoAlertSummary(alertNotes)}`);
}