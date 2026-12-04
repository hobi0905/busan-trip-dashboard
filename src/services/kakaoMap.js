// @module src/services/kakaoMap.js
// 카카오맵 SDK 로드 · 장소 검색/지오코딩 · 카카오 지도 표면
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { cleanPlaceName, krGazetteerSearch, krKindRank, normPlaceQuery, placeAddressText } from "./places.js";
import { haversineKm } from "../utils/geo.js";
import { kakaoMapsApi, llToKakao, mapLevelToZoom, mapZoomToLevel } from "./mapEngine.js";
import { pinHtml } from "../ui/pinMerge.js";
import { defaultMapView } from "../ui/home.js";



/* =====================================================================
   🔎 카카오 로컬 검색 — 국내 장소·호텔·역·주소의 단일 기준
   · keywordSearch로 장소명을 찾고, 주소처럼 보이면 addressSearch를 더한다
   · 결과는 앱의 공통 형태({name, sub, lat, lng, kind, city, source})로 맞춘다
   ===================================================================== */
export let __kakaoPlaces = null;

export function kakaoPlacesService() {
  const kakao = kakaoMapsApi();
  if (!kakao || !kakao.maps || !kakao.maps.services) return null;
  if (!__kakaoPlaces) { try { __kakaoPlaces = new kakao.maps.services.Places(); } catch (e) { return null; } }
  return __kakaoPlaces;
}

// 카카오 장소 문서 → 앱 공통 장소 결과
export function kakaoDocToPlace(doc, query) {
  if (!doc) return null;
  const lat = Number(doc.y);
  const lng = Number(doc.x);
  if (!isFinite(lat) || !isFinite(lng)) return null;
  const name = String(doc.place_name || doc.address_name || "").trim() || String(query || "").trim();
  if (!name) return null;
  const addr = String(doc.road_address_name || doc.address_name || "").trim();
  return {
    name,
    sub: addr,
    roadAddress: String(doc.road_address_name || "").trim() || addr,
    address: String(doc.address_name || "").trim(),
    lat, lng,
    kind: kakaoDocKind(doc),
    city: kakaoDocCity(addr),
    source: "카카오",
    phone: String(doc.phone || ""),
    placeUrl: String(doc.place_url || ""),
    category: String(doc.category_name || ""),
    distance: doc.distance != null ? Number(doc.distance) : null
  };
}

export function kakaoDocKind(doc) {
  const code = String(doc?.category_group_code || "").toUpperCase();
  const cat = `${doc?.category_group_name || ""} ${doc?.category_name || ""}`;
  if (code === "SW8" || /지하철|전철/.test(cat)) return "station";
  if (/공항|터미널/.test(cat)) return "airport";
  if (code === "AT4" || code === "CT1" || code === "AD5" || /관광|명소|문화|공원|숙박|호텔|리조트/.test(cat)) return "attraction";
  if (/자연|해수욕장|계곡|산$|섬/.test(cat)) return "nature";
  if (/음식점|카페|술집|마트|편의점|은행|병원|약국|학교|학원|주차|중개|공공기관/.test(cat)) return "etc";
  return "etc";
}

export function kakaoDocCity(addr) {
  const parts = String(addr || "").split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  // '부산광역시 해운대구 ...' → '부산' (시·도 이름만)
  return parts[0].replace(/(특별시|광역시|특별자치시|특별자치도|도)$/, "").replace(/(시|군|구)$/, "");
}

// 카카오 키워드 검색 (Promise)
export function kakaoKeywordSearch(query, opts = {}) {
  return new Promise((resolve) => {
    const kakao = kakaoMapsApi();
    const places = kakaoPlacesService();
    const q = String(query || "").trim();
    if (!places || !q) return resolve([]);
    let done = false;
    const finish = (list) => { if (done) return; done = true; clearTimeout(timer); resolve(list || []); };
    const timer = setTimeout(() => finish([]), opts.timeout || 6000);
    const params = { size: Math.max(1, Math.min(15, Number(opts.limit) || 8)) };
    try {
      if (opts.location && isFinite(Number(opts.location.lat)) && isFinite(Number(opts.location.lng))) {
        params.location = new kakao.maps.LatLng(Number(opts.location.lat), Number(opts.location.lng));
        if (opts.radius) params.radius = Math.max(1, Math.min(20000, Number(opts.radius)));
        if (opts.sort === "distance") params.sort = kakao.maps.services.SortBy.DISTANCE;
      }
      if (opts.bounds) params.bounds = opts.bounds;
      if (opts.categoryCode) params.category_group_code = opts.categoryCode;
      places.keywordSearch(q, (data, status) => {
        finish(status === kakao.maps.services.Status.OK && Array.isArray(data) ? data : []);
      }, params);
    } catch (e) { finish([]); }
  });
}

// 카카오 카테고리 검색 (Promise) — 가까운 역·주변 맛집처럼 분류로 찾을 때
export function kakaoCategorySearch(code, opts = {}) {
  return new Promise((resolve) => {
    const kakao = kakaoMapsApi();
    const places = kakaoPlacesService();
    if (!places || !code) return resolve([]);
    let done = false;
    const finish = (list) => { if (done) return; done = true; clearTimeout(timer); resolve(list || []); };
    const timer = setTimeout(() => finish([]), opts.timeout || 6000);
    const params = { size: Math.max(1, Math.min(15, Number(opts.limit) || 8)) };
    try {
      if (opts.location) {
        params.location = new kakao.maps.LatLng(Number(opts.location.lat), Number(opts.location.lng));
        if (opts.radius) params.radius = Math.max(1, Math.min(20000, Number(opts.radius)));
        if (opts.sort === "distance") params.sort = kakao.maps.services.SortBy.DISTANCE;
      }
      if (opts.bounds) params.bounds = opts.bounds;
      places.categorySearch(code, (data, status) => {
        finish(status === kakao.maps.services.Status.OK && Array.isArray(data) ? data : []);
      }, params);
    } catch (e) { finish([]); }
  });
}

// 카카오 주소 검색 (Promise) — '부산 해운대구 센텀중앙로 97' 같은 도로명·지번 주소
export function kakaoAddressSearch(query) {
  return new Promise((resolve) => {
    const kakao = kakaoMapsApi();
    const q = String(query || "").trim();
    if (!kakao || !kakao.maps || !kakao.maps.services || !q) return resolve([]);
    try {
      if (!__kakaoGeocoder) __kakaoGeocoder = new kakao.maps.services.Geocoder();
    } catch (e) { return resolve([]); }
    let done = false;
    const finish = (list) => { if (done) return; done = true; clearTimeout(timer); resolve(list || []); };
    const timer = setTimeout(() => finish([]), 6000);
    try {
      __kakaoGeocoder.addressSearch(q, (data, status) => {
        if (status !== kakao.maps.services.Status.OK || !Array.isArray(data)) return finish([]);
        finish(data.map(d => ({
          place_name: d.address_name || q,
          address_name: d.address_name || "",
          road_address_name: (d.road_address && d.road_address.address_name) || "",
          x: d.x,
          y: d.y,
          category_group_code: "",
          category_name: "주소"
        })));
      });
    } catch (e) { finish([]); }
  });
}

export function looksLikeAddress(q) {
  const s = String(q || "").trim();
  if (!s) return false;
  return /(로|길)\s*\d+(-\d+)?$/.test(s) || /\d+-\d+/.test(s) || /(특별시|광역시|특별자치시|특별자치도)\s/.test(s) || /(동|읍|면)\s*\d/.test(s);
}

// 국내 통합 장소 검색 — 카카오 키워드 → (필요하면) 주소 검색
export async function kakaoPlaceSearch(query, opts = {}) {
  const kakao = kakaoMapsApi();
  const q = String(query || "").trim();
  if (!kakao || !q) return [];
  const limit = Math.max(1, Math.min(15, Number(opts.limit) || 8));
  let docs = await kakaoKeywordSearch(q, { limit, location: opts.location, radius: opts.radius, sort: opts.sort, bounds: opts.bounds });
  // 주소로 검색하거나 키워드 결과가 비었을 때는 주소 검색도 함께 본다
  if (looksLikeAddress(q) || !docs.length) {
    const addr = await kakaoAddressSearch(q);
    if (addr.length) docs = docs.concat(addr);
  }
  const out = docs.map(d => kakaoDocToPlace(d, q)).filter(Boolean);
  return dedupePlaceResults(out).slice(0, limit);
}

// 한 곳만 필요할 때 (호텔·명소 좌표) — 이름이 가장 잘 맞는 결과를 고른다
export async function kakaoGeocodeOne(query, opts = {}) {
  const q = String(query || "").trim();
  if (!q || !kakaoMapsApi()) return null;
  const variants = [];
  const add = (v) => { const t = String(v || "").trim(); if (t && !variants.includes(t)) variants.push(t); };
  const stripped = q.replace(/^(호텔|Hotel|HOTEL)\s*/i, "").replace(/\s*(호텔|Hotel)$/i, "").trim();
  // 여행지가 있으면 '호텔명 + 여행지'를 먼저 본다 — 다른 동네 동명 숙소를 피한다
  const cityHint = String(opts.cityHint || "").trim();
  if (cityHint && !q.includes(cityHint)) { add(`${q} ${cityHint}`); if (stripped) add(`${stripped} ${cityHint}`); }
  add(q);
  if (stripped && stripped !== q) add(stripped);
  const nq = normPlaceQuery(q);
  const core = normPlaceQuery(stripped || q);
  for (const v of variants.slice(0, 4)) {
    const docs = await kakaoKeywordSearch(v, { limit: 8 });
    const places = docs.map(d => kakaoDocToPlace(d, v)).filter(Boolean);
    if (!places.length) continue;
    const exact = places.find(p => normPlaceQuery(p.name) === nq)
      || places.find(p => core.length >= 2 && normPlaceQuery(p.name).includes(core))
      || places[0];
    return { lat: exact.lat, lng: exact.lng, source: `카카오맵: ${exact.name}`, name: exact.name, address: placeAddressText(exact) };
  }
  const addr = await kakaoAddressSearch(opts.cityHint && !q.includes(opts.cityHint) ? `${opts.cityHint} ${q}` : q);
  const first = addr.map(d => kakaoDocToPlace(d, q)).filter(Boolean)[0];
  if (first) return { lat: first.lat, lng: first.lng, source: "카카오맵 주소", name: first.name, address: placeAddressText(first) };
  return null;
}

export function remoteKindOf(props, cls, type) {
  const hay = `${props?.osm_key || cls || ""} ${props?.osm_value || type || ""}`.toLowerCase();
  if (/aeroway|aerodrome|airport/.test(hay)) return "airport";
  if (/railway|station|halt|subway|train|public_transport|bus_station|bus_stop/.test(hay)) return "station";
  if (/terminal/.test(hay)) return "terminal";
  if (/tourism|attraction|museum|viewpoint|gallery|zoo|theme_park|hotel/.test(hay)) return "attraction";
  if (/park|garden|beach|nature_reserve|peak/.test(hay)) return "nature";
  if (/city|town|village|borough|district|suburb|quarter|neighbourhood|place/.test(hay)) return "area";
  return "etc";
}

export let __remoteSearchToken = 0;
// Photon + Nominatim을 한국어·국내 우선으로 조회하고 역·공항·관광지 타입을 우선 정렬한다
export async function remotePlaceSearch(q, opts = {}) {
  const query = String(q || "").trim();
  if (!query) return [];
  const limit = Math.max(3, Math.min(12, opts.limit || 8));
  const krOnly = opts.krOnly !== false;
  const token = ++__remoteSearchToken;
  const out = [];
  // 🇰🇷 국내는 카카오 로컬 검색이 기준 — 한글 호텔·상호·역·주소를 정확히 찾는다
  if (krOnly && kakaoMapsApi()) {
    try {
      const kakaoOut = await kakaoPlaceSearch(query, { limit });
      if (token === __remoteSearchToken) out.push(...kakaoOut);
    } catch (e) { /* 카카오 실패 → 아래 OSM 보조 검색 */ }
    if (out.length >= Math.min(3, limit)) return out;
  }
  try {
    const bbox = krOnly ? "&bbox=124.3,32.8,132.3,38.9" : "";
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&lang=ko&limit=${limit}${bbox}`;
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 4200) : null;
    const r = await fetch(url, ctl ? { signal: ctl.signal } : undefined);
    if (timer) clearTimeout(timer);
    const d = await r.json();
    (d?.features || []).forEach(f => {
      const pr = f.properties || {};
      const co = f.geometry?.coordinates || [];
      const nm = pr.name || pr.street || pr.city || "";
      if (!nm || co.length < 2) return;
      if (krOnly && pr.countrycode && String(pr.countrycode).toUpperCase() !== "KR") return;
      const photonAddr = [pr.city || pr.state, pr.street, pr.district || pr.locality, pr.housenumber].filter(Boolean).join(" ");
      out.push({
        name: nm,
        sub: photonAddr,
        roadAddress: photonAddr,
        lat: Number(co[1]), lng: Number(co[0]),
        kind: remoteKindOf(pr, pr.osm_key, pr.osm_value), city: pr.city || "", source: "Photon"
      });
    });
  } catch (e) { /* Photon 실패 → Nominatim으로 */ }
  if (token !== __remoteSearchToken) return out;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&extratags=1&accept-language=ko&limit=${limit}${krOnly ? "&countrycodes=kr" : ""}&q=${encodeURIComponent(query)}`;
    const r = await fetch(url);
    const arr = await r.json();
    (Array.isArray(arr) ? arr : []).forEach(p => {
      const lat = parseFloat(p.lat), lng = parseFloat(p.lon);
      if (isNaN(lat) || isNaN(lng)) return;
      const ad = p.address || {};
      const osmAddr = [ad.city || ad.town || ad.province, ad.borough || ad.suburb, ad.road, ad.house_number].filter(Boolean).join(" ");
      out.push({
        name: p.name || (String(p.display_name || "").split(",")[0] || query),
        sub: osmAddr,
        roadAddress: osmAddr,
        lat, lng, kind: remoteKindOf(null, p.class, p.type), city: ad.city || ad.town || "", source: "Nominatim"
      });
    });
  } catch (e) { /* 네트워크 실패 → 내장 결과만 */ }
  return out;
}


export function dedupePlaceResults(list) {
  const seen = new Map();
  list.forEach(it => {
    if (!it || !it.name || typeof it.lat !== "number" || typeof it.lng !== "number") return;
    const key = normPlaceQuery(it.name) + "|" + it.lat.toFixed(3) + "," + it.lng.toFixed(3);
    const loose = normPlaceQuery(it.name);
    if (seen.has(key)) return;
    // 이름이 같고 좌표가 300m 안이면 중복
    const near = [...seen.values()].some(v => normPlaceQuery(v.name) === loose && haversineKm(v.lat, v.lng, it.lat, it.lng) < 0.3);
    if (near) return;
    seen.set(key, it);
  });
  return [...seen.values()];
}

export function rankPlaceResults(list, q) {
  const nq = normPlaceQuery(q);
  return list.map((it, i) => {
    const n = normPlaceQuery(it.name);
    let s = 0;
    if (n === nq) s = 120;
    else if (n.startsWith(nq)) s = 100;
    else if (n.includes(nq)) s = 70;
    else s = 40;
    s += krKindRank(it.kind) * 0.8;
    if (it.source === "내장") s += 14;       // 국내 주요 지명·역은 내장 DB를 우선
    s -= Math.min(10, Math.max(0, n.length - nq.length) * 0.5);
    return { it, s, i };
  }).sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.it);
}

// 내장 DB + Photon + Nominatim 통합 검색 (국내는 역·공항·관광지 우선)
export async function smartPlaceSearch(q, opts = {}) {
  const rawQuery = String(q || "").trim();
  const query = cleanPlaceName(rawQuery) || rawQuery;   // 🏨 '룸타입·인원' 꼬리표는 검색어에서 뺀다
  if (!query) return [];
  const krOnly = opts.krOnly !== undefined ? opts.krOnly : isDomesticTrip();
  const local = krGazetteerSearch(query, opts.localLimit || 6);
  if (opts.localOnly) return local;
  let remote = [];
  try { remote = await remotePlaceSearch(query, { limit: opts.limit || 8, krOnly }); } catch (e) { remote = []; }
  const merged = dedupePlaceResults([...local, ...remote]);
  return rankPlaceResults(merged, query).slice(0, Math.max(1, opts.limit || 8));
}

export function isDomesticTrip() {
  const m = state?.meta || {};
  if (m.tripType === "overseas") return false;
  if (m.country && !/^(대한민국|한국|KR|South Korea)$/i.test(String(m.country))) return false;
  return true;
}

/* =====================================================================
   🗺️ 지도 엔진 — 카카오맵(기본) · Leaflet(폴백)
   · 국내 여행은 카카오맵 JavaScript SDK로 그린다 (한국 호텔·상호·역 이름이 정확)
   · SDK·도메인·네트워크 문제로 카카오맵을 못 쓰면 Leaflet/OSM으로 자동 폴백
   · 홈·일정·큰 지도 세 화면과 모든 검색·지오코딩이 이 엔진 하나를 함께 쓴다
   ===================================================================== */
export const KAKAO_JS_KEY = "e961424d581998443b3efe28c80976fb";
export const KAKAO_SDK_URL = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_JS_KEY}&libraries=services&autoload=false`;

export function createKakaoSurface(hostId, opts = {}) {
  const kakao = kakaoMapsApi();
  const host = document.getElementById(hostId);
  if (!kakao || !host) return null;
  const view = defaultMapView();
  const startCenter = opts.center || view.center;
  const startLevel = opts.level != null ? opts.level : mapZoomToLevel(opts.zoom != null ? opts.zoom : view.zoom);
  const map = new kakao.maps.Map(host, {
    center: new kakao.maps.LatLng(startCenter[0], startCenter[1]),
    level: startLevel,
    draggable: true,
    scrollwheel: true,
    disableDoubleClick: false,
    disableDoubleClickZoom: false
  });

  let overlays = [];
  let shapes = [];
  let popupOverlay = null;
  let popupOpenedAt = 0;
  let alive = true;
  const listeners = { click: [], zoomend: [], moveend: [] };

  const fire = (evt) => {
    (listeners[evt] || []).slice().forEach(fn => { try { fn(); } catch (e) { console.warn(e); } });
  };
  const closePopup = () => {
    if (!popupOverlay) return;
    try { popupOverlay.setMap(null); } catch (e) {}
    popupOverlay = null;
  };
  try {
    kakao.maps.event.addListener(map, "click", () => { closePopup(); fire("click"); });
    kakao.maps.event.addListener(map, "zoom_changed", () => fire("zoomend"));
    kakao.maps.event.addListener(map, "idle", () => fire("moveend"));
  } catch (e) { console.warn(e); }

  // 확대·축소 버튼 (지도 위 오른쪽) — 카카오 기본 컨트롤 대신 앱 모양으로 맞춘다
  const zoomUi = document.createElement("div");
  zoomUi.className = "map-zoom";
  zoomUi.innerHTML = `<button type="button" aria-label="확대">+</button><button type="button" aria-label="축소">−</button>`;
  zoomUi.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const lv = map.getLevel();
    map.setLevel(btn === zoomUi.firstElementChild ? Math.max(1, lv - 1) : Math.min(14, lv + 1));
  });
  ["mousedown", "touchstart", "dblclick"].forEach(t => zoomUi.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
  host.appendChild(zoomUi);

  const surface = {
    backend: "kakao",
    get alive() { return alive; },
    get lastPopupAt() { return popupOpenedAt; },
    raw: map,
    hostEl() { return host; },
    relayout() { if (alive) { try { map.relayout(); } catch (e) {} } },
    invalidateSize() { surface.relayout(); },
    getZoom() { return mapLevelToZoom(map.getLevel()); },
    getLevel() { return map.getLevel(); },
    applyDefaultView() {
      const v = defaultMapView();
      map.setLevel(mapZoomToLevel(v.zoom), { animate: false });
      map.setCenter(new kakao.maps.LatLng(v.center[0], v.center[1]));
    },
    setView(ll, zoom) {
      if (!ll) return;
      map.setLevel(mapZoomToLevel(zoom != null ? zoom : 15), { animate: false });
      map.setCenter(llToKakao(ll));
    },
    flyTo(ll, zoom) {
      if (!ll) return;
      const target = llToKakao(ll);
      try {
        map.setLevel(mapZoomToLevel(zoom != null ? zoom : 15), { animate: true });
        map.panTo(target);
      } catch (e) { map.setCenter(target); }
    },
    fitBounds(lls, pad = {}) {
      const list = (lls || []).filter(ll => Array.isArray(ll) && isFinite(ll[0]) && isFinite(ll[1]));
      if (!list.length) return;
      const pts = list.map(ll => llToKakao(ll));
      if (pts.length === 1) {
        map.setLevel(mapZoomToLevel(pad.singleZoom != null ? pad.singleZoom : 15), { animate: false });
        map.setCenter(pts[0]);
        return;
      }
      const bounds = new kakao.maps.LatLngBounds();
      pts.forEach(p => bounds.extend(p));
      const top = Number(pad.top) || 0, right = Number(pad.right) || 0;
      const bottom = Number(pad.bottom) || 0, left = Number(pad.left) || 0;
      try { map.setBounds(bounds, top, right, bottom, left); }
      catch (e) { try { map.setBounds(bounds); } catch (e2) {} }
      if (pad.maxZoom != null) {
        // Leaflet maxZoom(가까운 한계) → 카카오는 레벨이 작을수록 가깝다.
        // 맞춘 레벨이 한계보다 더 가까우면(=작으면) 한계 레벨로 물러난다.
        const maxLevel = mapZoomToLevel(pad.maxZoom);
        if (map.getLevel() < maxLevel) map.setLevel(maxLevel);
      }
    },
    containerPoint(ll) {
      try {
        const p = map.getProjection().containerPointFromCoords(llToKakao(ll));
        return { x: p.x, y: p.y };
      } catch (e) { return null; }
    },
    fromContainerPoint(pt) {
      try {
        const ll = map.getProjection().coordsFromContainerPoint(new kakao.maps.Point(pt.x, pt.y));
        return [ll.getLat(), ll.getLng()];
      } catch (e) { return null; }
    },
    clearMarkers() { overlays.forEach(o => { try { o.setMap(null); } catch (e) {} }); overlays = []; },
    clearShapes() { shapes.forEach(s => { try { s.setMap(null); } catch (e) {} }); shapes = []; },
    clear() { surface.clearMarkers(); surface.clearShapes(); closePopup(); },
    showPopup(html, ll) {
      closePopup();
      if (!html || !ll) return;
      const wrap = document.createElement("div");
      wrap.className = "map-pop-wrap";
      wrap.innerHTML = `<div class="map-pop">${html}</div>`;
      const overlay = new kakao.maps.CustomOverlay({
        position: llToKakao(ll),
        content: wrap,
        xAnchor: 0.5,
        yAnchor: 1,
        zIndex: 20,
        clickable: true
      });
      overlay.setMap(map);
      popupOverlay = overlay;
      popupOpenedAt = Date.now();
      wrap.addEventListener("click", (e) => { e.stopPropagation(); closePopup(); });
    },
    closePopup() { closePopup(); },
    addMarker(m) {
      const node = document.createElement("div");
      node.innerHTML = m.html != null ? m.html : pinHtml(m.num, m.active, m.homePin);
      const content = node.firstElementChild || node;
      const overlay = new kakao.maps.CustomOverlay({
        position: llToKakao(m.ll),
        content,
        xAnchor: 0.5,
        yAnchor: 0.5,
        zIndex: 3 + (Number(m.zIndexOffset) > 0 ? 1 : 0),
        clickable: true
      });
      overlay.setMap(map);
      overlays.push(overlay);
      const handle = {
        ll: m.ll,
        openPopup() { surface.showPopup(m.popup || "", m.ll); },
        close() { overlay.setMap(null); }
      };
      content.addEventListener("click", (e) => { e.stopPropagation(); handle.openPopup(); });
      return handle;
    },
    polyline(lls, style = {}) {
      const path = (lls || []).filter(Boolean).map(ll => llToKakao(ll));
      if (path.length < 2) return;
      const line = new kakao.maps.Polyline({
        path,
        strokeWeight: style.weight || 3,
        strokeColor: style.color || "#0284c7",
        strokeOpacity: style.opacity != null ? style.opacity : 0.85,
        strokeStyle: style.dashArray ? "dashed" : "solid"
      });
      line.setMap(map);
      shapes.push(line);
    },
    on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
    once(evt, fn) {
      const arr = listeners[evt] = listeners[evt] || [];
      const wrap = () => {
        const i = arr.indexOf(wrap);
        if (i >= 0) arr.splice(i, 1);
        fn();
      };
      arr.push(wrap);
    },
    destroy() {
      alive = false;
      closePopup();
      overlays.forEach(o => { try { o.setMap(null); } catch (e) {} });
      shapes.forEach(s => { try { s.setMap(null); } catch (e) {} });
      overlays = [];
      shapes = [];
      try { zoomUi.remove(); } catch (e) {}
      try { host.innerHTML = ""; } catch (e) {}
    }
  };
  return surface;
}