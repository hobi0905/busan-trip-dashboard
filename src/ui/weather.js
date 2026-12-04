// @module src/ui/weather.js
// 날씨 탭 — 예보 · 일출/일몰 · 옷차림
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { CITY_GEO, HEATWAVE_APPARENT, apparentFromDry, getCountryPreset, outfitFor, seasonalEstimate } from "../config/presets.js";
import { fmtMD, ymdLocal } from "../utils/date.js";
import { canEdit, saveState } from "../state/store.js";
import { escapeAttr } from "../utils/format.js";
import { defaultHomeCity } from "../services/places.js";
import { kakaoAddressSearch, kakaoDocToPlace, kakaoGeocodeOne } from "../services/kakaoMap.js";
import { calcDistKm } from "../utils/geo.js";
import { isDomesticTripSafe, kakaoMapsApi } from "../services/mapEngine.js";
import { formatBackupTime } from "../state/cloudSync.js";
import { renderAirportAlert } from "../domain/openingHours.js";



export function renderWeather() {
  const list = state.weather || [];
  const emptyBox = document.getElementById("weather-list");
  if (!list.length) {
    emptyBox.innerHTML = `<div class="card" style="font-size:12.5px;color:var(--muted);">아직 날씨 카드가 없어요. 위의 <strong>🔄 일정 도시별 날씨 새로고침</strong>을 눌러 주세요.</div>`;
  } else {
    emptyBox.innerHTML = list.map(w => {
      const hasTemp = typeof w.minTemp === "number" && typeof w.maxTemp === "number";
      const temps = hasTemp ? `${w.minTemp}° / ${w.maxTemp}°` : "—";
      const sun = sunTimesForEntry(w);
      const metaBits = [];
      if (w.wind) metaBits.push(`💨 ${w.wind}`);
      if (w.feelsLike) metaBits.push(w.feelsLike);
      if (typeof w.apparentMax === "number" && w.apparentMax >= HEATWAVE_APPARENT) metaBits.push(`🔥 폭염 기준(체감 ${Math.round(w.apparentMax)}°)`);
      if (sun.sunrise) metaBits.push(`🌅 일출 ${sun.sunrise}`);
      if (sun.sunset) metaBits.push(`🌇 일몰 ${sun.sunset}`);
      return `
            <div class="card">
              <div class="weather-top">
                <div>
                  <div style="font-weight:800;font-size:15px;">${w.icon || "🌤️"} ${w.day || ""}</div>
                  <div style="font-size:12px;color:var(--muted);">${w.cityLabel ? `<span class="city-chip">🏙️ ${w.cityLabel}</span> ` : ""}${[w.area, w.condition].filter(Boolean).join(" · ")}</div>
                </div>
                <div class="w-temp">${temps}</div>
              </div>
              ${metaBits.length ? `<div style="font-size:12px;color:#475569;">${metaBits.join(" · ")}</div>` : ""}
              ${w.home ? `
              <div class="wx-home-row">
                <div class="wx-cell home">
                  <div class="wx-cell-label">🏠 집 · ${escapeAttr(w.home.label)} (${w.home.dayKind || "출발·귀가"})</div>
                  <div class="wx-cell-temp">${w.home.icon} ${w.home.minTemp}° / ${w.home.maxTemp}°</div>
                  <div class="wx-cell-sub">${escapeAttr(w.home.condition || "")}${w.home.feelsLike ? ` · ${escapeAttr(w.home.feelsLike)}` : ""}${w.home.wind ? ` · 💨 ${escapeAttr(w.home.wind)}` : ""}</div>
                </div>
                <div class="wx-cell">
                  <div class="wx-cell-label">🏙️ 여행지 · ${escapeAttr(w.cityLabel || "")}</div>
                  <div class="wx-cell-temp">${w.icon} ${temps}</div>
                  <div class="wx-cell-sub">${escapeAttr(w.condition || "")}${w.feelsLike ? ` · ${escapeAttr(w.feelsLike)}` : ""}${w.wind ? ` · 💨 ${escapeAttr(w.wind)}` : ""}</div>
                </div>
              </div>` : ""}
              <div class="outfit-box">
                <div style="font-weight:800;color:var(--ocean-dark);margin-bottom:3px;">🧥 권장 옷차림: ${w.outfit || "-"}</div>
                <div style="color:#334155;">${w.tip || ""}</div>
              </div>
              ${w.sourceLabel ? `<div class="w-src" style="margin-top:6px;">출처: ${w.sourceLabel}${w.fetchedAt ? ` · ${formatBackupTime(w.fetchedAt)} 조회` : ""}</div>` : ""}
            </div>
          `;
    }).join("");
  }
  const note = document.getElementById("weather-city-note");
  const homeInput = document.getElementById("home-city-input");
  if (homeInput && document.activeElement !== homeInput) homeInput.value = defaultHomeCity();
  const homeNote = document.getElementById("home-city-note");
  if (homeNote) {
    const ds = state.days || [];
    const hasHome = list.some(w => w && w.home);
    homeNote.textContent = hasHome
      ? "첫날·마지막 날 카드에 🏠 집(출발지) 날씨를 여행지와 나란히 보여줘요."
      : (ds.length ? "첫날·마지막 날 카드에 집 날씨도 함께 보여줘요. '🔄 일정 도시별 날씨 새로고침'을 누르면 같이 조회됩니다." : "일정에 날짜가 있어야 집 날씨도 함께 보여질 수 있어요.");
  }
  if (note) {
    const isOverseas = state.meta?.tripType === "overseas";
    note.textContent = isOverseas
      ? "일정의 도시를 읽어 그날 그 도시 날씨로 보여드려요 (예보 → 작년 같은 기간 → 계절 평년 순)."
      : "일정의 도시를 읽어 그날 그 도시 날씨를 보여드려요 — 출발 16일 전부터는 실시간 예보로 자동 전환됩니다.";
  }
  renderAirportAlert();
}

/* =====================================================================
   일정 도시별 날씨: Open-Meteo 지오코딩 + 예보 (+ 작년 같은 기간 + 계절 평년)
   ===================================================================== */
export const WMO_KO = {
  0: ["☀️", "맑음"], 1: ["🌤️", "대체로 맑음"], 2: ["⛅", "구름 조금"], 3: ["☁️", "흐림"],
  45: ["🌫️", "안개"], 48: ["🌫️", "서리 안개"],
  51: ["🌦️", "약한 이슬비"], 53: ["🌦️", "이슬비"], 55: ["🌧️", "강한 이슬비"],
  56: ["🌧️", "어는 이슬비"], 57: ["🌧️", "어는 이슬비"],
  61: ["🌦️", "약한 비"], 63: ["🌧️", "비"], 65: ["🌧️", "강한 비"],
  66: ["🌧️", "어는 비"], 67: ["🌧️", "어는 비"],
  71: ["🌨️", "약한 눈"], 73: ["🌨️", "눈"], 75: ["❄️", "강한 눈"], 77: ["❄️", "싸락눈"],
  80: ["🌦️", "약한 소나기"], 81: ["🌧️", "소나기"], 82: ["⛈️", "강한 소나기"],
  85: ["🌨️", "소낙눈"], 86: ["❄️", "강한 소낙눈"],
  95: ["⛈️", "뇌우"], 96: ["⛈️", "뇌우·우박"], 99: ["⛈️", "뇌우·우박"]
};
export function wmoInfo(code) {
  if (WMO_KO[code]) return WMO_KO[code];
  const c = Number(code);
  if (!isFinite(c)) return ["🌤️", "구름 조금"];
  if (c >= 95) return ["⛈️", "뇌우"];
  if (c >= 80) return ["🌧️", "소나기"];
  if (c >= 70) return ["🌨️", "눈"];
  if (c >= 60) return ["🌧️", "비"];
  if (c >= 50) return ["🌦️", "이슬비"];
  return ["🌤️", "구름 조금"];
}

// 🏙️ 여행지(목적지) 기준점 — state.meta.destination의 도시
export function tripDestinationAnchor() {
  const dest = String(state.meta?.destination || "").split(/[(\s·,]/)[0].replace(/\(.*?\)/g, "").trim();
  if (!dest) return null;
  const knownKey = Object.keys(CITY_GEO).find(k => dest.includes(k) || k.includes(dest));
  if (knownKey) return { label: knownKey, lat: CITY_GEO[knownKey].lat, lon: CITY_GEO[knownKey].lon };
  return { label: dest, lat: null, lon: null };
}

// 일정 항목에서 '그 일정이 실제로 있는 곳' (출발/귀가 이동 구간이면 도착지)
export function itemArrivePlace(it) {
  if (!it) return null;
  if (typeof it.lat !== "number" || typeof it.lng !== "number") return null;
  const isMove = Boolean(it.fromPlace || it.toPlace || String(it.place || "").includes("→"));
  let name = "";
  if (isMove) {
    name = it.toPlace || String(it.place || "").split("→").pop().replace(/\(.*?\)/g, "").trim();
  } else {
    name = String(it.place || "").replace(/\(.*?\)/g, "").trim();
  }
  return { name, lat: it.lat, lon: it.lng, move: isMove };
}

// 그날 여행지 도시: 집·출발지가 아니라 실제 여행지(목적지) 좌표를 우선한다
export function deriveDayCity(day) {
  if (!day) return null;
  if (day.city) return { label: day.cityLabel || day.city, query: day.city, lat: day.lat, lon: day.lng };
  const anchor = tripDestinationAnchor();
  const anchorHasCoord = Boolean(anchor && typeof anchor.lat === "number");
  const places = (day.items || []).map(itemArrivePlace).filter(Boolean);
  let pick = null;
  if (anchorHasCoord) {
    // 여행지 도시와 같은 권역(45km 이내)에 있는 첫 장소 — 1일차는 '부산역 도착'이 여기가 된다
    pick = places.find(p => calcDistKm(anchor.lat, anchor.lon, p.lat, p.lon) <= 45) || null;
  }
  if (!pick) pick = places.find(p => !p.move) || places[0] || null;

  if (pick && (!anchor || !anchorHasCoord || calcDistKm(anchor.lat, anchor.lon, pick.lat, pick.lon) <= 45)) {
    // 여행지 도시 안이면 도시 이름으로 표시 (예: 🏙️ 부산 · 부산역)
    return {
      label: anchor?.label || pick.name,
      query: anchor?.label || pick.name,
      lat: pick.lat, lon: pick.lon,
      areaDetail: pick.move ? pick.name : ""
    };
  }
  if (pick) return { label: pick.name, query: pick.name, lat: pick.lat, lon: pick.lon };
  const area = String(day.area || "").trim();
  if (area) {
    const first = area.split(/[·,>\/]/)[0].replace(/\(.*?\)/g, "").trim();
    if (first) return { label: first, query: first };
  }
  // 새로 만든 일정처럼 날짜만 있는 경우 목적지로 조회
  if (anchor?.label) return { label: anchor.label, query: anchor.label };
  return null;
}

export async function geocodeCity(entry, countryCode) {
  const knownKey = Object.keys(CITY_GEO).find(k => String(entry.query || entry.label || "").includes(k));
  if (knownKey) {
    const g = CITY_GEO[knownKey];
    return { lat: g.lat, lon: g.lon, label: entry.label || knownKey, country: g.country };
  }
  const cacheKey = "trip_city_geo_v1";
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem(cacheKey) || "{}"); } catch {}
  const ck = `${entry.query || entry.label}|${countryCode || ""}`;
  if (cache[ck]) return cache[ck];
  // 🗺️ 국내 여행지는 카카오맵 주소·키워드 검색으로 먼저 확정한다
  if (kakaoMapsApi() && isDomesticTripSafe()) {
    const cityQ = String(entry.query || entry.label || "").trim();
    try {
      let hit = null;
      if (cityQ) {
        const addr = await kakaoAddressSearch(cityQ);
        hit = addr.map(d => kakaoDocToPlace(d, cityQ)).filter(Boolean)[0] || null;
        if (!hit) {
          const key = await kakaoGeocodeOne(cityQ);
          if (key) hit = { lat: key.lat, lng: key.lng, name: key.name || cityQ };
        }
      }
      if (hit && isFinite(hit.lat) && isFinite(hit.lng)) {
        const geo = { lat: hit.lat, lon: hit.lng, label: entry.label || hit.name || cityQ, country: countryCode || "KR" };
        cache[ck] = geo;
        try { localStorage.setItem(cacheKey, JSON.stringify(cache)); } catch {}
        return geo;
      }
    } catch (e) { /* 카카오 실패 → 아래 범용 지오코딩 */ }
  }
  try {
    let url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(entry.query || entry.label)}&count=5&language=ko&format=json`;
    if (countryCode) url += `&countryCode=${countryCode}`;
    const r = await fetch(url);
    if (r.ok) {
      const j = await r.json();
      const hit = (j.results || [])[0];
      if (hit) {
        const geo = { lat: hit.latitude, lon: hit.longitude, label: entry.label || hit.name, country: hit.country_code };
        cache[ck] = geo;
        try { localStorage.setItem(cacheKey, JSON.stringify(cache)); } catch {}
        return geo;
      }
    }
  } catch {}
  if (typeof entry.lat === "number") return { lat: entry.lat, lon: entry.lon, label: entry.label, country: countryCode };
  return null;
}

export function fmtSunset(iso) {
  if (!iso) return "";
  const m = String(iso).match(/T(\d{2}:\d{2})/);
  return m ? m[1] : "";
}

/* 일출·일몰 계산 (예보에 값이 없을 때 쓰는 계절 추정) */
export function estimateSunTimes(lat, lon, dateStr) {
  const d = new Date(String(dateStr || "") + "T12:00:00");
  if (isNaN(d)) return { sunrise: "", sunset: "" };
  const N = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
  const rad = Math.PI / 180;
  const decl = -23.44 * Math.cos(2 * Math.PI * (N + 10) / 365) * rad;
  const phi = (typeof lat === "number" ? lat : 37) * rad;
  const lonN = typeof lon === "number" ? lon : 127;
  const B = 2 * Math.PI * (N - 81) / 364;
  const eotMin = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const tzGuess = Math.round(lonN / 15);
  const solarNoon = 12 + (tzGuess * 15 - lonN) / 15 - eotMin / 60;
  const cosH = -Math.tan(phi) * Math.tan(decl);
  const H = Math.acos(Math.max(-1, Math.min(1, cosH))) / rad;
  const halfDay = H / 15;
  const fmtH = (h) => {
    let hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    if (mm === 60) { hh += 1; mm = 0; }
    hh = ((hh % 24) + 24) % 24;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  };
  if (!isFinite(halfDay)) return { sunrise: "", sunset: "" };
  return { sunrise: fmtH(solarNoon - halfDay), sunset: fmtH(solarNoon + halfDay) };
}

export function sunTimesForEntry(w) {
  const sun = { sunrise: w.sunrise || "", sunset: w.sunset || "" };
  if (sun.sunrise && sun.sunset) return sun;
  const dayObj = (state.days || []).find(d => d.day === w.dayNum);
  const dateStr = dayObj?.date || state.meta?.startDate;
  if (!dateStr) return sun;
  const dest = String(state.meta?.destination || "부산");
  const key = Object.keys(CITY_GEO).find(k => dest.includes(k));
  const geo = key ? CITY_GEO[key] : { lat: 35.17, lon: 129.07 };
  const est = estimateSunTimes(geo.lat, geo.lon, dateStr);
  return { sunrise: sun.sunrise || est.sunrise, sunset: sun.sunset || est.sunset };
}

export async function fetchDayWeather(geo, dateStr) {
  // 1) 실시간 예보 (오늘부터 16일 이내)
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${geo.lat}&longitude=${geo.lon}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset` +
      `&timezone=auto&start_date=${dateStr}&end_date=${dateStr}`;
    const r = await fetch(u);
    if (r.ok) {
      const j = await r.json();
      const tmax = j.daily?.temperature_2m_max?.[0];
      const tmin = j.daily?.temperature_2m_min?.[0];
      if (typeof tmax === "number" && typeof tmin === "number") {
        const amax = j.daily?.apparent_temperature_max?.[0];
        const amin = j.daily?.apparent_temperature_min?.[0];
        return {
          source: "forecast", sourceLabel: "실시간 예보",
          min: tmin, max: tmax,
          apparentMax: typeof amax === "number" ? amax : apparentFromDry(tmax, tmin),
          apparentMin: typeof amin === "number" ? amin : apparentFromDry(tmax, tmin),
          code: j.daily.weather_code?.[0],
          wind: j.daily.wind_speed_10m_max?.[0],
          rainProb: j.daily.precipitation_probability_max?.[0],
          sunrise: fmtSunset(j.daily.sunrise?.[0]),
          sunset: fmtSunset(j.daily.sunset?.[0])
        };
      }
    }
  } catch {}
  // 2) 작년 같은 기간 실측 (아카이브)
  try {
    const d = new Date(dateStr + "T00:00:00");
    const from = new Date(d.getFullYear() - 1, d.getMonth(), d.getDate() - 2);
    const to = new Date(d.getFullYear() - 1, d.getMonth(), d.getDate() + 2);
    const u = `https://archive-api.open-meteo.com/v1/archive?latitude=${geo.lat}&longitude=${geo.lon}` +
      `&start_date=${ymdLocal(from)}&end_date=${ymdLocal(to)}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,wind_speed_10m_max,sunrise,sunset&timezone=auto`;
    const r = await fetch(u);
    if (r.ok) {
      const j = await r.json();
      const maxes = (j.daily?.temperature_2m_max || []).filter(v => typeof v === "number");
      const mins = (j.daily?.temperature_2m_min || []).filter(v => typeof v === "number");
      if (maxes.length && mins.length) {
        const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
        const codes = (j.daily?.weather_code || []).filter(v => typeof v === "number");
        const code = codes.length ? codes.sort((a, b) => codes.filter(x => x === b).length - codes.filter(x => x === a).length)[0] : 3;
        const rains = (j.daily?.precipitation_sum || []).filter(v => typeof v === "number");
        const winds = (j.daily?.wind_speed_10m_max || []).filter(v => typeof v === "number");
        const appMaxes = (j.daily?.apparent_temperature_max || []).filter(v => typeof v === "number");
        const appMins = (j.daily?.apparent_temperature_min || []).filter(v => typeof v === "number");
        const aMax = appMaxes.length ? avg(appMaxes) : apparentFromDry(avg(maxes), avg(mins));
        const aMin = appMins.length ? avg(appMins) : apparentFromDry(avg(maxes), avg(mins));
        return {
          source: "archive", sourceLabel: "작년 같은 기간 실측",
          min: avg(mins), max: avg(maxes), code,
          apparentMax: aMax, apparentMin: aMin,
          wind: winds.length ? avg(winds) : null,
          rainProb: rains.length ? Math.min(90, Math.round(rains.filter(r => r > 0.5).length / rains.length * 100)) : null,
          sunrise: fmtSunset((j.daily?.sunrise || [])[0]),
          sunset: fmtSunset((j.daily?.sunset || [])[0])
        };
      }
    }
  } catch {}
  return null;
}

export let weatherFetching = false;
export const weatherAutoFetched = {};

export async function refreshCityWeather(silent = false) {
  if (weatherFetching) return;
  weatherFetching = true;
  const btn = document.getElementById("weather-refresh-btn");
  const note = document.getElementById("weather-city-note");
  if (btn) { btn.disabled = true; btn.textContent = "⏳ 도시별 조회 중..."; }
  try {
    const countryCode = (getCountryPreset(state.meta?.country) || {}).code || "";
    const entries = [];
    let attempted = 0, live = 0;
    for (const day of state.days || []) {
      const prev = (state.weather || []).find(x => x.dayNum === day.day);
      const city = deriveDayCity(day);
      const dayLabel = `${day.day}일차 · ${fmtMD(day.date)}`;
      if (!city || !city.query) {
        entries.push({
          dayNum: day.day, day: dayLabel, cityLabel: "", area: day.area || "",
          icon: "🌤️", condition: "도시 미지정", minTemp: null, maxTemp: null,
          outfit: prev?.outfit || "",
          tip: "일정에 도시(장소)를 추가하면 그 도시 날씨로 다시 조회해 드려요.",
          source: "none", sourceLabel: ""
        });
        continue;
      }
      attempted++;
      const geo = await geocodeCity(city, countryCode);
      const got = geo ? await fetchDayWeather(geo, day.date) : null;
      if (got) live++;
      const month = new Date(day.date + "T00:00:00").getMonth();
      const est = seasonalEstimate(city.label, month, geo?.lat ?? city.lat);
      const minT = got ? got.min : est.min;
      const maxT = got ? got.max : est.max;
      const appMaxT = (got && typeof got.apparentMax === "number") ? got.apparentMax : apparentFromDry(maxT, minT);
      const appMinT = (got && typeof got.apparentMin === "number") ? got.apparentMin : apparentFromDry(maxT, minT);
      const [icon, condition] = got ? wmoInfo(got.code) : ["🌤️", "계절 평년 기준"];
      const sunTimes = geo ? estimateSunTimes(geo.lat, geo.lon, day.date) : { sunrise: "", sunset: "" };
      entries.push({
        dayNum: day.day, day: dayLabel,
        cityLabel: city.label,
        area: [city.areaDetail, day.areaDetail].filter(Boolean).filter(v => v !== city.label).filter((v, i, a) => a.indexOf(v) === i).join(" · "),
        icon, condition,
        minTemp: Math.round(minT), maxTemp: Math.round(maxT),
        apparentMax: Math.round(appMaxT), apparentMin: Math.round(appMinT),
        wind: got && typeof got.wind === "number" ? `${Math.round(got.wind)}km/h` : "",
        feelsLike: `체감 ${Math.round(appMinT)}~${Math.round(appMaxT)}°C`,
        sunrise: got?.sunrise || sunTimes.sunrise,
        sunset: got?.sunset || sunTimes.sunset,
        outfit: outfitFor(minT, maxT, got?.rainProb || 0, appMaxT),
        tip: got
          ? `${city.label} ${got.sourceLabel} 기준` + (typeof got.rainProb === "number" ? ` · 강수확률 ${Math.round(got.rainProb)}%` : "")
          : `${city.label}의 계절 평년값이에요. 출발 2주 전부터는 실시간 예보로 바뀝니다.`,
        source: got ? got.source : "seasonal",
        sourceLabel: got ? got.sourceLabel : "계절 평년 추정",
        fetchedAt: new Date().toISOString()
      });
    }
    // 🏠 첫날(출발일)·마지막 날(귀가일)은 집(출발지) 날씨도 함께 조회
    const dayList = state.days || [];
    if (dayList.length) {
      const homeName = defaultHomeCity();
      const homeGeo = await geocodeCity({ query: homeName, label: homeName });
      if (homeGeo) {
        const targets = dayList.length > 1 ? [dayList[0], dayList[dayList.length - 1]] : [dayList[0]];
        for (const d of targets) {
          const entry = entries.find(e => e.dayNum === d.day);
          if (!entry || !d.date) continue;
          const hGot = await fetchDayWeather(homeGeo, d.date);
          const hMonth = new Date(d.date + "T00:00:00").getMonth();
          const hEst = seasonalEstimate(homeName, hMonth, homeGeo.lat);
          const hMin = hGot ? hGot.min : hEst.min;
          const hMax = hGot ? hGot.max : hEst.max;
          const hMinA = hGot && typeof hGot.apparentMin === "number" ? hGot.apparentMin : apparentFromDry(hMax, hMin);
          const hMaxA = hGot && typeof hGot.apparentMax === "number" ? hGot.apparentMax : apparentFromDry(hMax, hMin);
          const [hIcon, hCond] = hGot ? wmoInfo(hGot.code) : ["🌤️", "계절 평년 기준"];
          entry.home = {
            label: homeName,
            icon: hIcon,
            condition: hCond,
            minTemp: Math.round(hMin), maxTemp: Math.round(hMax),
            wind: hGot && typeof hGot.wind === "number" ? `${Math.round(hGot.wind)}km/h` : "",
            feelsLike: `체감 ${Math.round(hMinA)}~${Math.round(hMaxA)}°C`,
            sourceLabel: hGot ? hGot.sourceLabel : "계절 평년 추정",
            dayKind: d.day === dayList[0].day ? "출발일" : "귀가일"
          };
        }
      }
    }

    state.weather = entries;
    saveState(true);
    renderWeather();
    if (note) {
      note.textContent = attempted
        ? `도시 ${attempted}일 조회 완료 · 실시간/실측 ${live}일 · 계절 평년 ${attempted - live}일`
        : "일정에 도시(장소)가 없어 조회할 수 없어요.";
    }
    if (!silent && !attempted) alert("일정에 도시(장소)가 없어 조회할 수 없어요. 일정에 장소를 먼저 추가해 주세요.");
  } catch (e) {
    console.error("weather refresh error", e);
    if (!silent) alert("날씨를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
  } finally {
    weatherFetching = false;
    if (btn) { btn.disabled = false; btn.textContent = "🔄 일정 도시별 날씨 새로고침"; }
  }
}

// 🏠 집(출발지) 도시 지정 — 첫날·마지막 날 카드에 함께 표시
export function saveHomeCity() {
  const el = document.getElementById("home-city-input");
  const v = (el?.value || "").trim();
  if (!v) return alert("집(출발지) 도시를 입력해 주세요. 예: 인천");
  if (!canEdit()) return alert("읽기 전용 권한이라 설정을 바꿀 수 없어요.");
  state.meta = state.meta || {};
  state.meta.homeCity = v.slice(0, 20);
  saveState();
  const homeNote = document.getElementById("home-city-note");
  if (homeNote) homeNote.textContent = `🏠 집 도시를 '${state.meta.homeCity}'(으)로 저장했어요. 날씨를 다시 불러오는 중...`;
  refreshCityWeather(true);
}

export function buildOverseasWeatherSeed(days, preset) {
  return (days || []).map(d => {
    const label = d.cityLabel || preset?.defaultCityLabel || "";
    const known = Object.keys(CITY_GEO).find(k => label.includes(k));
    const baseGeo = known ? CITY_GEO[known] : (preset?.code === "AU" ? { lat: -33.87, lon: 151.21 } : null);
    const lat = d.lat ?? baseGeo?.lat;
    const lon = d.lng ?? baseGeo?.lon;
    const month = new Date(d.date + "T00:00:00").getMonth();
    const est = seasonalEstimate(label, month, lat);
    const sun = estimateSunTimes(lat, lon, d.date);
    const seedAppMax = apparentFromDry(est.max, est.min);
    const seedAppMin = (typeof seedAppMax === "number" ? seedAppMax : est.max) - Math.max(2, Math.round((est.max - est.min) / 2));
    return {
      dayNum: d.day,
      day: `${d.day}일차 · ${fmtMD(d.date)}`,
      cityLabel: label,
      area: [label, d.areaDetail].filter(Boolean).join(" · "),
      icon: "🌤️", condition: "계절 평년 기준",
      minTemp: est.min, maxTemp: est.max,
      apparentMax: seedAppMax, apparentMin: seedAppMin,
      feelsLike: `체감 ${seedAppMin}~${seedAppMax}°C`,
      sunrise: sun.sunrise, sunset: sun.sunset,
      outfit: outfitFor(est.min, est.max, 0, seedAppMax),
      tip: `${label ? label + " " : ""}계절 평년값이에요. '일정 도시별 날씨 새로고침'을 누르면 실제 예보로 바뀝니다.`,
      source: "seasonal", sourceLabel: "계절 평년 추정"
    };
  });
}

export function tripTempRange() {
  const ws = (state.weather || []).filter(w => typeof w.maxTemp === "number" && typeof w.minTemp === "number");
  if (ws.length) {
    const min = Math.min(...ws.map(w => w.minTemp));
    const max = Math.max(...ws.map(w => w.maxTemp));
    const apps = ws.map(w => typeof w.apparentMax === "number" ? w.apparentMax : apparentFromDry(w.maxTemp, w.minTemp)).filter(v => typeof v === "number");
    const appMins = ws.map(w => typeof w.apparentMin === "number" ? w.apparentMin : apparentFromDry(w.maxTemp, w.minTemp)).filter(v => typeof v === "number");
    return {
      min, max,
      apparentMax: apps.length ? Math.max(...apps) : apparentFromDry(max, min),
      apparentMin: appMins.length ? Math.min(...appMins) : apparentFromDry(max, min)
    };
  }
  const dates = (state.days || []).map(d => d.date).filter(Boolean);
  const month = dates.length ? new Date(dates[0] + "T00:00:00").getMonth() : new Date().getMonth();
  const dest = String(state.meta?.destination || "부산");
  const key = Object.keys(CITY_GEO).find(k => dest.includes(k));
  const est = seasonalEstimate(dest, month, key ? CITY_GEO[key].lat : undefined);
  return { ...est, apparentMax: apparentFromDry(est.max, est.min), apparentMin: apparentFromDry(est.max, est.min) };
}

/* =====================================================================
   도시별 날씨 자동 갱신 (국내·해외 동일: 출발 16일 전부터 실시간 예보)
   ===================================================================== */
export function autoRefreshWeather() {
  const key = `${currentSyncId}|${state.meta?.startDate || ""}|${(state.days || []).length}`;
  const last = weatherAutoFetched[key];
  if (last && Date.now() - last < 10 * 60 * 1000) return;
  weatherAutoFetched[key] = Date.now();
  setTimeout(() => {
    try { if (!weatherFetching) refreshCityWeather(true); } catch (e) { console.warn(e); }
  }, 500);
}