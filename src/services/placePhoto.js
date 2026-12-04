// @module src/services/placePhoto.js
// 장소 대표 사진 조회(위키백과·위키미디어·네이버)와 폴백
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { escapeAttr, escapeHtmlText } from "../utils/format.js";
import { mapSearchLabel, mapSearchUrl } from "./mapLinks.js";
import { cleanPlaceName } from "./places.js";



/* =====================================================================
   📷 장소 사진 자동 조회 (위키백과 한국어/영어 · 위키미디어 공용)
   · 외부 유료 API 키 없이 브라우저에서 CORS(origin=*)로만 호출한다.
   · 결과는 메모리 + localStorage(bsdash_photo_cache_v1)에만 저장한다.
     (여행 데이터·클라우드에는 아무것도 쓰지 않는다)
   · 위키백과/공용에서 확인되지 않는 작은 맛집·카페는 사진을 억지로
     붙이지 않고 '📷 사진 보기'(네이버 사진 검색) 버튼으로 넘긴다.
   ===================================================================== */
export const PHOTO_MEM = new Map();
export const PHOTO_STORE_KEY = "bsdash_photo_cache_v2";
export const PHOTO_TTL_HIT = 30 * 24 * 60 * 60 * 1000;
export const PHOTO_TTL_MISS = 7 * 24 * 60 * 60 * 1000;
export let photoStoreCache = null;
export let photoLastCallAt = 0;
export let photoChain = Promise.resolve();

export const PHOTO_REGION_EN = {
  "부산": "busan", "서울": "seoul", "인천": "incheon", "제주": "jeju", "서귀포": "seogwipo",
  "강릉": "gangneung", "여수": "yeosu", "경주": "gyeongju", "시드니": "sydney",
  "카툼바": "katoomba", "블루마운틴": "blue mountains", "멜버른": "melbourne", "도쿄": "tokyo",
  "오사카": "osaka", "교토": "kyoto", "파리": "paris", "런던": "london", "뉴욕": "new york"
};
export const PHOTO_STOPWORDS = /(체크인|체크아웃|산책로|산책|가이드\s*투어|투어|야경|브런치|모닝\s*커피|점심|저녁|식사|구경|방문|선택|이동|탑승|환승|출발|도착|복귀|입국심사|세관|짐\s*보관|물품보관함|일정\s*시작|무료|해변|체류\s*\d+분)/g;
export const PHOTO_GENERIC = new Set(["카페", "맛집", "식당", "호텔", "숙소", "리조트", "펍", "바", "술집", "시장", "산책", "투어", "일정", "이동", "공원", "역", "공항", "터미널", "비치", "전망대", "카페거리"]);

export function photoStore() {
  if (photoStoreCache) return photoStoreCache;
  try { photoStoreCache = JSON.parse(localStorage.getItem(PHOTO_STORE_KEY) || "{}") || {}; } catch { photoStoreCache = {}; }
  return photoStoreCache;
}
export function photoStoreSave() {
  try {
    const keys = Object.keys(photoStoreCache || {});
    if (keys.length > 500) {
      keys.sort((a, b) => (photoStoreCache[a].at || 0) - (photoStoreCache[b].at || 0));
      keys.slice(0, keys.length - 500).forEach(k => { delete photoStoreCache[k]; });
    }
    localStorage.setItem(PHOTO_STORE_KEY, JSON.stringify(photoStoreCache));
  } catch { /* 저장 공간이 없으면 메모리 캐시로만 동작 */ }
}

export function photoNorm(s) {
  return String(s == null ? "" : s).toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
}
export function photoLongestCommon(a, b) {
  if (!a || !b) return 0;
  let best = 0;
  const prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = a[i - 1] === b[j - 1] ? diag + 1 : 0;
      if (prev[j] > best) best = prev[j];
      diag = tmp;
    }
  }
  return best;
}
// 문서 제목이 장소명과 같은 곳을 가리키는지 점수화 (엉뚱한 사진 방지)
// 3 = 이름이 사실상 같음, 2 = 이름 핵심어가 제목과 일치, 1 = 부분 일치(좌표가 있는 장소 문서만 통과)
export function photoTitleScore(cand, title) {
  const t = String(title || "");
  // 영어 문서의 '(Australia)' 같은 동명 구분 괄호만 떼고 비교한다 (한국어 제목의 괄호는 다른 곳을 가리키는 경우가 많다)
  const base = /[A-Za-z]/.test(t) ? t.replace(/\s*[\(（][^\)）]*[\)）]\s*$/, "").trim() : t;
  const a = photoNorm(cand), b = photoNorm(base || t);
  if (!a || !b) return 0;
  if (a === b) return 3;
  // 한국어 지명은 핵심어가 뒤에 온다 — 마지막 단어가 문서 제목과 같을 때만 인정
  const toks = String(cand).split(/[\s\-_·,.&/()]+/).map(photoNorm).filter(t => t.length >= 3);
  const head = toks.length ? toks[toks.length - 1] : "";
  if (head && b === head) return 2;
  const short = a.length <= b.length ? a : b;
  const long = a.length <= b.length ? b : a;
  if (short.length >= 4 && long.includes(short) && short.length / long.length >= 0.85) return 2;
  const common = photoLongestCommon(a, b);
  if (common >= 4 && common / short.length >= 0.6) return 1;
  return 0;
}
export function photoRegionTokens(region) {
  const out = [];
  const r = String(region || "").trim();
  if (!r) return out;
  out.push(r.toLowerCase());
  const en = PHOTO_REGION_EN[r];
  if (en) out.push(en);
  return out;
}
export function photoStripHtml(s) {
  return String(s || "").replace(/<[^>]*>/g, " ").replace(/&[a-z]+;/gi, " ");
}
export function naverPhotoUrl(name) {
  return "https://search.naver.com/search.naver?ssc=tab.image.all&where=image&sm=tab_jum&query=" + encodeURIComponent(name || "");
}
export function naverMapUrl(name) {
  return "https://map.naver.com/p/search/" + encodeURIComponent(cleanPlaceName(name) || String(name || "").trim());
}


// 이름에서 사진 조회에 쓸 후보 이름들을 뽑는다 (괄호 설명·수식어 제거)
export function photoCandidates(placeName) {
  const out = [];
  const push = (v) => {
    const s = String(v || "").replace(PHOTO_STOPWORDS, " ").replace(/\s+/g, " ").replace(/^[\s\-·,&/]+|[\s\-·,&/]+$/g, "").trim();
    const n = photoNorm(s);
    if (s.length < 2 || !n) return;
    if (PHOTO_GENERIC.has(n)) return;                       // '카페'·'숙소' 같은 일반명사만으로는 찾지 않는다
    if (out.some(x => photoNorm(x) === n)) return;
    out.push(s);
  };
  let raw = String(placeName || "");
  // 1) 괄호 안은 보통 설명('광안리', '선택' 등)이라 앞 후보에서는 빼고, 맨 뒤 후보로만 남긴다
  const parens = (String(placeName || "").match(/[\(\[（【][^\)\]）】]*[\)\]）】]/g) || [])
    .map(v => v.replace(/[\(\[（【\)\]）】]/g, " ")).map(v => v.replace(/\s+/g, " ").trim())
    .filter(v => v.length >= 3);
  raw = raw.replace(/[\(\[（【][^\)\]）】]*[\)\]）】]/g, " ");
  // 2) '&' 와 '·' 로 이어진 복합 장소는 각각 시도
  raw.split(/&|·|\s+[–—]\s+|,/).forEach(part => push(part));
  // 3) 수식어 제거본도 후보로
  const cleaned = String(raw).replace(PHOTO_STOPWORDS, " ").replace(/\s+/g, " ").trim();
  push(cleaned);
  // 4) 지점명 접미사 제거 (전포점·광안점 …)
  push(cleaned.replace(/\s*[가-힣A-Za-z0-9]{1,6}점$/, ""));
  // 5) '하버브리지 파이론 룩아웃'처럼 수식어가 붙은 이름은 앞쪽 핵심어만
  const words = cleaned.split(" ").filter(Boolean);
  if (words.length > 3) push(words.slice(0, 3).join(" "));
  if (words.length >= 2 && photoNorm(words[0]).length >= 4) push(words[0]);
  // 6) 그래도 없으면 괄호 안에 적힌 이름(예: 루나파크)을 마지막으로 시도
  parens.slice(0, 2).forEach(p => push(p));
  return out.slice(0, 4);
}

// 이동·메모성 카드는 사진을 조회하지 않는다 (관광지·식당·카페·숙소 중심)
export function shouldLookupPhoto(item) {
  if (item && item.kind === "memo") return false;          // 📝 메모 카드는 사진을 찾지 않는다
  const p = String(item && item.place != null ? item.place : "").trim();
  if (!p) return false;
  if (/→|↔|⇄/.test(p)) return false;                       // A → B 이동 카드
  if (/^(KTX|SRT|ITX|무궁화|새마을|누리로|항공|비행기|택시|버스|지하철)\b/.test(p)) return false;
  if (/(KTX|SRT|ITX)\s*\d|\b[A-Z]{2}\s?\d{2,4}\b/.test(p)) return false;  // 열차·항공편명
  if (/(출발|도착|복귀|이동|탑승|환승|체크아웃|물품보관|입국심사|세관|짐\s*보관|탑승구|게이트)/.test(p)) return false;
  if (/(페리|선착장)\s*(이동|탑승)/.test(p)) return false;
  if (/^(일정\s*시작|체류|메모)/.test(p)) return false;
  return true;
}

/* =====================================================================
   🖼️ 대표 사진 — 모든 일정 카드에 딱 1장
   · 이동/교통 카드: 목적지(toPlace 또는 화살표 뒤 도착지명) 사진
   · 사진을 못 찾았거나 주소가 깨져도 빈 칸·깨진 이미지 대신 SVG 타일(데이터 URI)
   ===================================================================== */
export const PHOTO_STOP_WORDS = /(?:체크인|체크아웃|물품보관함?|도착|출발|복귀|이동|탑승|환승|방문|숙박)\s*$/;

// 사진으로 찾을 장소 이름 — 이동 카드는 도착지 기준
export function photoSubjectOf(item) {
  if (!item) return "";
  const raw = String(item.place != null ? item.place : "");
  const to = String(item.toPlace != null ? item.toPlace : "").trim();
  let name = to || "";
  if (!name) {
    const parts = raw.split(/\s*(?:→|↔|⇄|->|→)\s*/).map(s => s.trim()).filter(Boolean);
    name = parts.length > 1 ? parts[parts.length - 1] : raw;
  }
  return String(name)
    .replace(/^(?:🏨|🏠|🚉|✈️|🚌|🚇|🚕|🍽️|☕|📷|📍|🛍️|🛏️)\s*/u, "")
    .replace(/\(([^)]*)\)/g, (m, inner) => /KTX|SRT|ITX|호선|버스|열차|스카이캡슐|해변열차/i.test(inner) ? " " : ` ${inner} `)
    .replace(PHOTO_STOP_WORDS, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function photoRegionOfDay(dayObj) {
  const d = dayObj || {};
  return String(d.cityLabel || d.area || state.meta?.destination || "").split(/[(\s·]/)[0] || "";
}

// 요청 간 최소 간격을 두고 순서대로 호출한다 (위키미디어 429 방지)
export function photoGate() {
  photoChain = photoChain.then(() => new Promise(resolve => {
    const wait = Math.max(0, 140 - (Date.now() - photoLastCallAt));
    setTimeout(() => { photoLastCallAt = Date.now(); resolve(); }, wait);
  }));
  return photoChain;
}
export async function photoFetchJson(url, retry = 1) {
  for (let attempt = 0; attempt <= retry; attempt++) {
    await photoGate();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.status === 429 || res.status === 503) {
        if (attempt < retry) { await new Promise(r => setTimeout(r, 1400)); continue; }
        return null;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch { return null; }
  }
  return null;
}

export async function photoWikiLookup(lang, query, scoreText) {
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search`
    + `&gsrsearch=${encodeURIComponent(query)}&gsrlimit=5&gsrnamespace=0`
    + `&prop=pageimages%7Ccoordinates&piprop=thumbnail&pithumbsize=560&format=json&origin=*`;
  const data = await photoFetchJson(url);
  const pages = (data && data.query && data.query.pages) || {};
  const rows = Object.keys(pages).map(k => pages[k]).sort((a, b) => (a.index || 9) - (b.index || 9));
  const basis = scoreText || query;
  for (const row of rows) {
    const thumb = row.thumbnail && row.thumbnail.source;
    if (!thumb) continue;
    const hasCoord = Array.isArray(row.coordinates) && row.coordinates.length > 0;
    const score = photoTitleScore(basis, row.title);
    if (!(score >= 2 || (score >= 1 && hasCoord))) continue;
    return {
      url: thumb,
      title: row.title,
      pageUrl: `https://${lang}.wikipedia.org/wiki/` + encodeURIComponent(String(row.title).replace(/\s/g, "_")),
      source: lang === "ko" ? "위키백과" : "Wikipedia"
    };
  }
  return null;
}

export async function photoCommonsLookup(query, region) {
  const url = "https://commons.wikimedia.org/w/api.php?action=query&list=search"
    + `&srsearch=${encodeURIComponent(query + " filetype:bitmap")}&srlimit=6&srnamespace=6`
    + "&srprop=snippet&format=json&origin=*";
  const data = await photoFetchJson(url);
  const rows = (data && data.query && data.query.search) || [];
  if (!rows.length) return null;
  const tokens = photoRegionTokens(region);
  const qn = photoNorm(query);
  const scored = [];
  rows.forEach((row, i) => {
    const file = String(row.title || "").replace(/^File:/, "");
    const text = photoStripHtml(row.snippet) + " " + file;
    const textNorm = photoNorm(text);
    const hitName = (qn.length >= 2 && textNorm.includes(qn)) || photoTitleScore(query, file) >= 1;
    if (!hitName) return;
    const hitRegion = tokens.length ? tokens.some(t => text.toLowerCase().includes(t)) : true;
    scored.push({ file, i, hitRegion });
  });
  if (!scored.length) return null;
  // 지역명이 확인되는 사진을 우선하고, 지역 정보가 있고 하나도 안 맞으면 엉뚱한 사진을 붙이지 않는다
  const pick = scored.find(x => x.hitRegion) || (tokens.length ? null : scored[0]);
  if (!pick) return null;
  return {
    url: "https://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(pick.file) + "?width=560",
    title: pick.file.replace(/\.(jpe?g|png|gif|webp|tiff?)$/i, "").replace(/_/g, " "),
    pageUrl: "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(pick.file.replace(/\s/g, "_")),
    source: "Wikimedia Commons"
  };
}

export async function photoLookup(name, region) {
  for (const cand of photoCandidates(name)) {
    if (cand.length < 2) continue;
    const ko = await photoWikiLookup("ko", cand);
    if (ko) return { ...ko, place: name };
    // 영어권 장소명은 영어 위키백과도 확인한다 (한국어 설명이 섞인 이름은 그대로 쓰지 않는다)
    const latinWords = String(cand).match(/[A-Za-z][A-Za-z0-9'\.\-]*(?:\s+[A-Za-z0-9'\.\-]+)*/g) || [];
    const latin = latinWords.map(s => s.trim()).filter(s => s.length >= 3).sort((a, b) => b.length - a.length)[0];
    const hasHangul = /[가-힣]/.test(cand);
    const latinWordCount = latin ? latin.split(/\s+/).length : 0;
    if (latin && (!hasHangul || latinWordCount >= 2)) {
      const regionEn = PHOTO_REGION_EN[String(region || "").trim()] || "";
      const enQuery = (!hasHangul || regionEn) && regionEn ? `${latin} ${regionEn}` : latin;
      const en = await photoWikiLookup("en", enQuery, latin);
      if (en) return { ...en, place: name };
    }
    // 공용 검색은 이름이 너무 짧으면 엉뚱한 파일이 걸리기 쉬워 4글자 이상만 본다
    if (photoNorm(cand).length >= 4) {
      const cm = await photoCommonsLookup(cand, region);
      if (cm) return { ...cm, place: name };
    }
  }
  return null;
}

export async function fetchPlacePhotoUrl(placeName, region) {
  const name = String(placeName || "").trim();
  if (name.length < 2) return null;
  const key = (photoNorm(name) + "|" + String(region || "").toLowerCase()).slice(0, 160);
  if (PHOTO_MEM.has(key)) return PHOTO_MEM.get(key);
  const store = photoStore();
  const hit = store[key];
  if (hit) {
    const ttl = hit.u ? PHOTO_TTL_HIT : PHOTO_TTL_MISS;
    if (Date.now() - (hit.at || 0) < ttl) {
      const val = hit.u ? { url: hit.u, title: hit.t || name, pageUrl: hit.p || "", source: hit.s || "", place: name } : null;
      PHOTO_MEM.set(key, val);
      return val;
    }
  }
  let result = null;
  try { result = await photoLookup(name, String(region || "")); } catch { result = null; }
  PHOTO_MEM.set(key, result);
  store[key] = result
    ? { u: result.url, t: result.title || "", p: result.pageUrl || "", s: result.source || "", at: Date.now() }
    : { u: "", at: Date.now() };
  photoStoreSave();
  return result;
}

// 카테고리별 대표 사진 폴백 타일 (SVG 데이터 URI — 인터넷·캐시 없이도 100% 뜼다)
export const PHOTO_FALLBACK_COLORS = {
  cafe: ["#fef3c7", "#f59e0b", "#b45309"],
  food: ["#ffe4e6", "#fb7185", "#be123c"],
  transit: ["#e0e7ff", "#818cf8", "#3730a3"],
  sight: ["#d1fae5", "#34d399", "#047857"],
  shopping: ["#ede9fe", "#a78bfa", "#6d28d9"],
  stay: ["#f5f5f4", "#a8a29e", "#57534e"],
  etc: ["#e2e8f0", "#94a3b8", "#475569"]
};

export function photoFallbackSvg(name, cat) {
  const key = PHOTO_FALLBACK_COLORS[cat] ? cat : "etc";
  const [bg, mid, fg] = PHOTO_FALLBACK_COLORS[key];
  const label = escapeHtmlText(String(name || "").replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "").trim().slice(0, 12)) || "여행";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" role="img">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs>`
    + `<rect width="160" height="160" fill="url(#g)"/>`
    + `<circle cx="118" cy="42" r="16" fill="${mid}" opacity="0.55"/>`
    + `<path d="M0 122 L44 74 L74 108 L96 86 L160 148 L160 160 L0 160 Z" fill="${mid}" opacity="0.65"/>`
    + `<path d="M0 138 L38 104 L70 132 L104 104 L160 156 L160 160 L0 160 Z" fill="${fg}" opacity="0.75"/>`
    + `<text x="80" y="46" font-size="15" font-family="system-ui,-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif" font-weight="700" text-anchor="middle" fill="${fg}">${label}</text>`
    + `</svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

export function photoFallbackElement(name, cat) {
  const img = document.createElement("img");
  img.className = "ph-thumb ph-fallback";
  img.src = photoFallbackSvg(name, cat);
  img.alt = name + " 대표 사진";
  img.title = name + " 네이버 사진 검색";
  img.addEventListener("click", (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    window.open(naverPhotoUrl(name), "_blank", "noopener");
  });
  return img;
}

export function photoSlotHtml(name, region, size, cat) {
  const safeName = escapeAttr(name);
  // 빈 칸이 잠시라도 생기지 않게 폴백 타일을 바로 깔고, 진짜 사진을 찾으면 그것으로 바꾼다
  return `<span class="ph-slot${size === "sm" ? " ph-sm" : ""}" data-ph="${safeName}" data-ph-region="${escapeAttr(region || "")}" data-ph-cat="${escapeAttr(cat || "etc")}">`
    + `<img class="ph-thumb ph-fallback" src="${photoFallbackSvg(name, cat)}" alt="${safeName} 대표 사진" />`
    + `</span>`;
}

export function photoBtnElement(name) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "ph-btn";
  b.textContent = "📷 사진 보기";
  b.title = name + " 네이버 사진 검색";
  b.addEventListener("click", (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    window.open(naverPhotoUrl(name), "_blank", "noopener");
  });
  return b;
}

export function photoThumbElement(name, res) {
  const img = document.createElement("img");
  img.className = "ph-thumb ph-fade";
  img.loading = "lazy";
  img.src = res.url;
  img.alt = name;
  img.title = name + " 사진 크게 보기";
  img.addEventListener("click", (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    openPlacePhotoPreview(name, res);
  });
  img.addEventListener("error", () => {
    // 주소가 깨졌으면 깨진 이미지 대신 폴백 타일로 바꾼다 (빈 칸 금지)
    const slot = img.parentElement;
    const cat = (slot && slot.getAttribute("data-ph-cat")) || "etc";
    if (slot) { slot.innerHTML = ""; slot.appendChild(photoFallbackElement(name, cat)); }
    PHOTO_MEM.delete((photoNorm(name) + "|").slice(0, 160));
  });
  return img;
}

// 렌더된 카드 안의 사진 자리를 순서대로 채운다 (폴백 타일은 이미 깔려 있음)
export async function hydratePlacePhotos(root) {
  const scope = root || document;
  const slots = Array.from(scope.querySelectorAll(".ph-slot[data-ph]:not([data-ph-done])"));
  for (const slot of slots) {
    slot.setAttribute("data-ph-done", "1");
    const name = slot.getAttribute("data-ph") || "";
    const region = slot.getAttribute("data-ph-region") || "";
    const cat = slot.getAttribute("data-ph-cat") || "etc";
    if (!name) continue;
    let res = null;
    try { res = await fetchPlacePhotoUrl(name, region); } catch { res = null; }
    if (!slot.isConnected) continue;
    if (res && res.url) {
      slot.innerHTML = "";
      slot.appendChild(photoThumbElement(name, res));
    } else if (!slot.querySelector("img.ph-thumb")) {
      slot.innerHTML = "";
      slot.appendChild(photoFallbackElement(name, cat));
    }
  }
}

export function openPlacePhotoPreview(name, res) {
  const modal = document.getElementById("place-photo-modal");
  if (!modal) return;
  document.getElementById("place-photo-title").textContent = name;
  const img = document.getElementById("place-photo-img");
  img.src = res && res.url ? res.url : "";
  img.alt = name;
  const src = document.getElementById("place-photo-src");
  if (src) src.textContent = res && res.source ? `사진 출처: ${res.source}${res.title ? " · " + res.title : ""}` : "";
  const links = [];
  if (res && res.pageUrl) links.push(`<a class="map-btn" href="${escapeAttr(res.pageUrl)}" target="_blank" rel="noopener">🖼️ 원본 사진</a>`);
  links.push(`<a class="map-btn" href="${escapeAttr(mapSearchUrl(name))}" target="_blank" rel="noopener">${mapSearchLabel()}</a>`);
  links.push(`<a class="map-btn" href="${escapeAttr(naverPhotoUrl(name))}" target="_blank" rel="noopener">📷 네이버 사진</a>`);
  document.getElementById("place-photo-links").innerHTML = links.join("");
  modal.classList.add("open");
}
export function closePlacePhoto() {
  const modal = document.getElementById("place-photo-modal");
  if (modal) modal.classList.remove("open");
  const img = document.getElementById("place-photo-img");
  if (img) img.removeAttribute("src");
}