// @module src/services/mapEngine.js
// 지도 엔진 선택(국내 카카오 / 해외 Leaflet)과 부팅
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { KAKAO_SDK_URL, createKakaoSurface, isDomesticTrip } from "./kakaoMap.js";
import { LEAFLET_CSS_URL, LEAFLET_JS_URL, createLeafletSurface } from "./leafletMap.js";
import { bigMapIdx, openBigMap, renderDayMap } from "../ui/dayMap.js";
import { renderHome } from "../ui/home.js";



export const MAP_ENGINE = { kakao: "idle", leaflet: "idle", kakaoPromise: null, leafletPromise: null, ready: false };

// 카카오맵 객체 (SDK 로드가 끝난 뒤에만 돌려준다)
export function kakaoMapsApi() {
  return (MAP_ENGINE.kakao === "ready" && window.kakao && window.kakao.maps) ? window.kakao : null;
}
export function leafletApi() {
  return (MAP_ENGINE.leaflet === "ready" && window.L && window.L.map) ? window.L : null;
}

// 카카오 SDK 로더 — autoload=false로 받고 kakao.maps.load()가 끝나야 지도·검색을 쓸 수 있다
export function loadKakaoMaps() {
  if (MAP_ENGINE.kakaoPromise) return MAP_ENGINE.kakaoPromise;
  MAP_ENGINE.kakaoPromise = new Promise((resolve, reject) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      MAP_ENGINE.kakao = "ready";
      resolve(window.kakao);
    };
    const fail = (why) => {
      if (settled) return;
      settled = true;
      MAP_ENGINE.kakao = "failed";
      reject(new Error(why || "kakao sdk failed"));
    };
    const boot = () => {
      try {
        if (!window.kakao || !window.kakao.maps) throw new Error("kakao sdk missing");
        if (typeof window.kakao.maps.load === "function") window.kakao.maps.load(() => done());
        else done();
      } catch (e) { fail(e && e.message); }
    };
    if (window.kakao && window.kakao.maps) return boot();
    try {
      const s = document.createElement("script");
      s.async = true;
      s.src = KAKAO_SDK_URL;
      s.onload = boot;
      s.onerror = () => fail("kakao sdk network");
      document.head.appendChild(s);
    } catch (e) { return fail("kakao sdk inject"); }
    setTimeout(() => fail("kakao sdk timeout"), 7000);
  });
  return MAP_ENGINE.kakaoPromise;
}

// Leaflet 폴백 로더 — 카카오를 못 쓸 때만 내려받는다 (해외 여행·SDK 차단·오프라인)
export function loadLeafletFallback() {
  if (MAP_ENGINE.leafletPromise) return MAP_ENGINE.leafletPromise;
  MAP_ENGINE.leafletPromise = new Promise((resolve, reject) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      MAP_ENGINE.leaflet = "ready";
      resolve(window.L);
    };
    const fail = (why) => {
      if (settled) return;
      settled = true;
      MAP_ENGINE.leaflet = "failed";
      reject(new Error(why || "leaflet failed"));
    };
    if (window.L && window.L.map) return done();
    try {
      if (!document.querySelector("link[data-map-leaflet]")) {
        const l = document.createElement("link");
        l.rel = "stylesheet";
        l.href = LEAFLET_CSS_URL;
        l.setAttribute("data-map-leaflet", "1");
        document.head.appendChild(l);
      }
      const s = document.createElement("script");
      s.async = true;
      s.src = LEAFLET_JS_URL;
      s.setAttribute("data-map-leaflet", "1");
      s.onload = done;
      s.onerror = () => fail("leaflet network");
      document.head.appendChild(s);
    } catch (e) { return fail("leaflet inject"); }
    setTimeout(() => fail("leaflet timeout"), 8000);
  });
  return MAP_ENGINE.leafletPromise;
}

export function isDomesticTripSafe() {
  try { return isDomesticTrip(); } catch (e) { return true; }
}

// 지금 여행에 쓸 지도 백엔드
// · 국내 → 카카오맵 우선(실패하면 Leaflet 폴백)
// · 해외 → Leaflet/OSM 전용. 카카오맵은 국내만 지원하므로 해외에는 절대 쓰지 않는다
export function pickMapBackend() {
  if (isDomesticTripSafe()) {
    if (kakaoMapsApi()) return "kakao";
    if (leafletApi()) return "leaflet";
    return null;
  }
  return leafletApi() ? "leaflet" : null;
}
export function mapEngineUsable() { return Boolean(pickMapBackend()); }
export function mapEngineLoading() {
  if (mapEngineUsable()) return false;
  return MAP_ENGINE.kakao === "idle" || MAP_ENGINE.leaflet === "idle" || MAP_ENGINE.kakao === "loading" || MAP_ENGINE.leaflet === "loading";
}

export let mapRefreshTimer = null;
export function refreshMapsAfterEngine() {
  clearTimeout(mapRefreshTimer);
  mapRefreshTimer = setTimeout(() => {
    try { if (document.getElementById("home-map")) renderHome(); } catch (e) { console.warn(e); }
    try { renderDayMap(); } catch (e) { console.warn(e); }
    try { if (document.getElementById("big-map-modal")?.classList.contains("open")) openBigMap(bigMapIdx); } catch (e) {}
  }, 40);
}

// 필요한 SDK를 확보한다 — 국내는 카카오, 해외는 Leaflet (실패하면 서로 대신 맡는다)
export function ensureMapEngine() {
  const domestic = isDomesticTripSafe();
  if (domestic) {
    if (kakaoMapsApi() || MAP_ENGINE.kakao === "failed") return;
    loadKakaoMaps().then(() => refreshMapsAfterEngine()).catch(() => {
      loadLeafletFallback().then(() => refreshMapsAfterEngine()).catch(() => {});
    });
    return;
  }
  if (leafletApi() || MAP_ENGINE.leaflet === "failed") return;
  loadLeafletFallback().then(() => refreshMapsAfterEngine()).catch(() => {});
}

// 🚀 첫 진입 — 국내는 카카오맵(실패하면 Leaflet), 해외는 Leaflet만 준비한다
export async function bootMapEngine() {
  if (MAP_ENGINE.booting) return;
  MAP_ENGINE.booting = true;
  const domestic = isDomesticTripSafe();
  try {
    if (domestic) await loadKakaoMaps();
    else await loadLeafletFallback();
  } catch (e) {
    console.warn("지도 SDK 준비 실패:", e && e.message);
    if (domestic) {
      try { await loadLeafletFallback(); } catch (e2) { console.warn("Leaflet도 불러오지 못했습니다:", e2 && e2.message); }
    }
  }
  MAP_ENGINE.booting = false;
  MAP_ENGINE.ready = mapEngineUsable();
  if (MAP_ENGINE.ready) refreshMapsAfterEngine();
  // 나중에 국내↔해외로 바뀌는 경우를 대비해 반대쪽 SDK도 조용히 준비해 둔다
  setTimeout(() => {
    if (domestic) loadLeafletFallback().then(() => { if (!isDomesticTripSafe()) refreshMapsAfterEngine(); }).catch(() => {});
    else loadKakaoMaps().then(() => { if (isDomesticTripSafe()) refreshMapsAfterEngine(); }).catch(() => {});
  }, 1500);
}

// 지도 배율 변환 — 카카오 level(1=가장 가까움) ↔ Leaflet zoom
// 실측: level 1 ≈ zoom 18.9 … level 14 ≈ zoom 5.9 이므로 zoom = 20 - level 로 맞춘다
export function mapZoomToLevel(zoom) {
  const z = Number(zoom);
  if (!isFinite(z)) return 8;
  return Math.max(1, Math.min(14, Math.round(20 - z)));
}
export function mapLevelToZoom(level) { return Math.max(0, 20 - Number(level || 8)); }

export function llToKakao(ll) {
  const kakao = kakaoMapsApi();
  return new kakao.maps.LatLng(Number(ll[0]), Number(ll[1]));
}

// 세 지도가 함께 쓰는 지도 표면 — 카카오/Leaflet을 같은 함수 이름으로 다룬다
export function createMapSurface(hostId, opts = {}) {
  const backend = pickMapBackend();
  if (!backend) return null;
  return backend === "kakao" ? createKakaoSurface(hostId, opts) : createLeafletSurface(hostId, opts);
}