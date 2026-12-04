// @module src/services/mapLinks.js
// 지도·길찾기 링크 URL 생성
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { cleanPlaceName } from "./places.js";
import { isDomesticTripSafe } from "./mapEngine.js";



/* =====================================================================
   🗺️ 지도 링크 — 국내 여행은 카카오맵, 해외 여행은 구글 지도
   · 카카오맵은 국내 지도만 지원하므로 해외 여행에는 절대 쓰지 않는다
   · 국내: /link/search/검색어 · /link/map/이름,위도,경도 · /link/by/{이동수단}/출발/도착
   · 해외: www.google.com/maps/search/?api=1&query=좌표(또는 장소명)
           www.google.com/maps/dir/?api=1&origin=…&destination=…&travelmode=…
   ===================================================================== */
export function mapLinkIsDomestic() { return isDomesticTripSafe(); }

export function kakaoMapSearchUrl(q) {
  return "https://map.kakao.com/link/search/" + encodeURIComponent(cleanPlaceName(q) || String(q || "").trim());
}

export function kakaoMapPlaceUrl(name, lat, lng) {
  const nm = (cleanPlaceName(name) || String(name || "")).replace(/,/g, " ").trim();
  const la = Number(lat), ln = Number(lng);
  if (nm && isFinite(la) && isFinite(ln)) {
    return `https://map.kakao.com/link/map/${encodeURIComponent(nm)},${la},${ln}`;
  }
  return kakaoMapSearchUrl(nm || name);
}

// 구글 지도용 좌표 문자열 — 값이 없거나 좌표 범위를 벗어나면 빈 문자열
export function googleCoordQuery(lat, lng) {
  if (lat == null || lng == null || lat === "" || lng === "") return "";
  const la = Number(lat), ln = Number(lng);
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return "";
  if (Math.abs(la) > 90 || Math.abs(ln) > 180 || (la === 0 && ln === 0)) return "";
  return `${la},${ln}`;
}

// 구글 지도 검색/장소 열기 — 좌표가 있으면 그 자리에 핀이 찍히고, 없으면 장소명으로 찾는다
export function googleMapSearchUrl(name, lat, lng) {
  const pair = googleCoordQuery(lat, lng);
  if (pair) return `https://www.google.com/maps/search/?api=1&query=${pair}`;
  const q = cleanPlaceName(name) || String(name || "").trim();
  return q
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
    : "https://www.google.com/maps/";
}

// 구글 길찾기 이동수단 — 구글 travelmode(walking·driving·transit)로 옮긴다
export function googleTravelMode(mode) {
  const m = String(mode || "");
  if (/도보|걷|산책/.test(m)) return "walking";
  if (/택시|자차|자동차|운전|렌터카/.test(m)) return "driving";
  return "transit";
}

// 구글 길찾기 지점 — 좌표가 있으면 'lat,lng', 없으면 인코딩한 장소명
export function googlePointText(p) {
  if (!p) return "";
  const pair = googleCoordQuery(p.lat, p.lng);
  if (pair) return pair;
  const nm = cleanPlaceName(p.name) || String(p.name || "").trim();
  return nm ? encodeURIComponent(nm) : "";
}

export function googleDirectionsUrl(from, to, mode) {
  const origin = googlePointText(from);
  const dest = googlePointText(to);
  if (!dest) return origin ? `https://www.google.com/maps/search/?api=1&query=${origin}` : "https://www.google.com/maps/";
  const params = ["api=1"];
  if (origin) params.push(`origin=${origin}`);
  params.push(`destination=${dest}`, `travelmode=${googleTravelMode(mode)}`);
  return `https://www.google.com/maps/dir/?${params.join("&")}`;
}

// 교통편 모달의 길찾기 버튼 — 국내는 카카오맵, 해외는 구글 지도
export function updateTransitDirLink() {
  const btn = document.getElementById("tr-naver-dir");
  if (!btn) return;
  const f = (document.getElementById("tr-from")?.value || "").trim();
  const t = (document.getElementById("tr-to")?.value || "").trim();
  if (mapLinkIsDomestic()) {
    btn.textContent = "🗺️ 카카오맵 길찾기";
    if (trFromCoord && trToCoord) {
      btn.href = kakaoDirectionsUrl({ ...trFromCoord, name: f || trFromCoord.name }, { ...trToCoord, name: t || trToCoord.name }, "대중교통");
    } else {
      btn.href = kakaoMapSearchUrl(t || f || "부산역");
    }
  } else {
    btn.textContent = "🗺️ 구글 길찾기";
    const from = trFromCoord ? { ...trFromCoord, name: f || trFromCoord.name } : { name: f };
    const to = trToCoord ? { ...trToCoord, name: t || trToCoord.name } : { name: t };
    btn.href = googleDirectionsUrl(from, to, "대중교통");
  }
}

// 장소 보기 링크
export function mapSearchUrl(name, lat, lng) {
  if (mapLinkIsDomestic()) {
    return (typeof lat === "number" && typeof lng === "number")
      ? kakaoMapPlaceUrl(name, lat, lng)
      : kakaoMapSearchUrl(name);
  }
  return googleMapSearchUrl(name, lat, lng);
}
export function mapSearchLabel() { return mapLinkIsDomestic() ? "🗺️ 카카오맵" : "🗺️ 구글 지도"; }

// 길찾기 링크 (도보·자동차·대중교통)
export function kakaoDirectionsUrl(from, to, mode) {
  const kind = mode === "택시" ? "car" : mode === "도보" ? "walk" : "traffic";
  const part = (p) => {
    if (!p) return "";
    const nm = String(p.name || "").replace(/,/g, " ").trim();
    const la = Number(p.lat), ln = Number(p.lng);
    if (nm && isFinite(la) && isFinite(ln)) return `${encodeURIComponent(nm)},${la},${ln}`;
    return "";
  };
  const a = part(from), b = part(to);
  if (a && b) return `https://map.kakao.com/link/by/${kind}/${a}/${b}`;
  if (b) return `https://map.kakao.com/link/to/${b}`;
  return kakaoMapSearchUrl((to && to.name) || (from && from.name) || "");
}

export function mapRouteUrl(from, to, mode) {
  if (mapLinkIsDomestic()) return kakaoDirectionsUrl(from, to, mode);
  return googleDirectionsUrl(from, to, mode);
}

// 일정 항목의 지도 검색어 (이동 카드는 도착지, '🏨 OO 복귀'는 숙소 이름)
export function itemPlaceQuery(it) {
  if (!it) return "";
  const to = String(it.toPlace || "").trim();
  if (to) return to;
  let p = String(it.place || "").trim();
  if (p.includes("→")) p = p.split("→").pop().trim();
  p = p.replace(/^[^가-힣A-Za-z0-9]+/, "")
    .replace(/\s*(출발|도착|체크인|체크아웃|복귀|물품보관함)\s*$/g, "")
    .trim();
  return cleanPlaceName(p) || p || String(it.place || "");
}

// 일정 카드의 길찾기 링크 — 국내는 카카오맵, 해외는 구글 길찾기로 맞춘다
export function itemRouteUrl(it) {
  if (!it || !it.routeUrl) return "";
  const stored = String(it.routeUrl);
  if (!mapLinkIsDomestic()) {
    // 일부러 다른 사이트(공식 예약 페이지 등)를 걸어 둔 링크는 건드리지 않는다
    if (stored && !/^https?:\/\/map\.(naver|kakao)\.com/.test(stored)) return stored;
    const from = it.fromPlace ? { name: it.fromPlace, lat: it.fromLat, lng: it.fromLng } : null;
    const to = it.toPlace
      ? { name: it.toPlace, lat: it.toLat, lng: it.toLng }
      : { name: itemPlaceQuery(it), lat: it.toLat != null ? it.toLat : it.lat, lng: it.toLng != null ? it.toLng : it.lng };
    return googleDirectionsUrl(from, to, it.moveMode);
  }
  if (!/map\.naver\.com/.test(stored)) return stored;
  const q = itemPlaceQuery(it);
  const hasCoord = (typeof it.lat === "number" && typeof it.lng === "number");
  return hasCoord
    ? `https://map.kakao.com/link/to/${encodeURIComponent(q)},${it.lat},${it.lng}`
    : kakaoMapSearchUrl(q);
}

// 일정 카드의 지도 링크 — 국내는 카카오맵, 해외는 구글 지도로 다시 계산한다
export function itemMapUrl(it) {
  if (!it) return "";
  const stored = String(it.mapUrl || "");
  const isMapLink = /^https?:\/\/map\.(naver|kakao)\.com/.test(stored);
  if (mapLinkIsDomestic()) {
    // 공식 예약 페이지처럼 일부러 다른 사이트를 걸어 둔 링크는 건드리지 않는다
    if (stored && !/^https?:\/\/map\.naver\.com/.test(stored)) return stored;
    const q = itemPlaceQuery(it);
    const hasCoord = (typeof it.lat === "number" && typeof it.lng === "number");
    return hasCoord ? kakaoMapPlaceUrl(q, it.lat, it.lng) : kakaoMapSearchUrl(q);
  }
  // 해외 — 예전에 저장된 네이버·카카오 지도 링크는 구글 지도로 다시 계산한다
  if (stored && !isMapLink) return stored;
  const q = itemPlaceQuery(it);
  // '이동' 카드의 lat/lng는 출발지일 수 있어 도착 좌표(toLat/toLng)만 믿는다
  if (String(it.toPlace || "").trim()) return googleMapSearchUrl(q, it.toLat, it.toLng);
  return googleMapSearchUrl(q, it.lat, it.lng);
}