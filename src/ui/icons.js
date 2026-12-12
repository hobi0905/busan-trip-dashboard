// @module src/ui/icons.js
// 듀오톤 컬러 뱃지 + 2색 인라인 SVG 아이콘 (2026-12 리뉴얼 · 옵션 1)
// 이모지 대신 쓰는 아이콘 모음. SVG는 모두 24x24 뷰박스, currentColor 또는 --d-ink/--d-back를 쓴다.

export const ICONS = {
  home: '<path d="M4 10.6 12 4l8 6.6V19a1.4 1.4 0 0 1-1.4 1.4H5.4A1.4 1.4 0 0 1 4 19z"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2.4"/><path d="M4 9.6h16M8.2 13.4h7.2M8.2 16.8h4"/>',
  sparkle: '<path d="M12 3.4 13.7 8l4.6 1.7-4.6 1.7L12 16l-1.7-4.6L5.7 9.7 10.3 8z"/><path d="M18.4 15.2l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z"/>',
  receipt: '<path d="M6 3.6h12v16.8l-2.4-1.6-2.4 1.6-2.4-1.6L8.4 20.4 6 18.8z"/><path d="M9.4 8h5.2M9.4 11.6h5.2M9.4 15.2h3"/>',
  weather: '<circle cx="9" cy="8.6" r="3"/><path d="M9 3.4v1.4M3.4 8.6H4.8M13.2 8.6h1.4M5 4.6l1 1M13 4.6l-1 1"/><path d="M8.6 18.6h8.2a2.7 2.7 0 0 0 .2-5.4 4 4 0 0 0-7.6.6 2.4 2.4 0 0 0-.8 4.8z"/>',
  check: '<circle cx="12" cy="12" r="8.2"/><path d="m8.4 12.2 2.5 2.5 4.7-5"/>',
  user: '<circle cx="12" cy="8" r="3.4"/><path d="M5.4 20c.4-3.6 3.2-5.6 6.6-5.6s6.2 2 6.6 5.6"/>',
  map: '<path d="M9.4 4 4 6.4v13.2l5.4-2.4 5.2 2.4L20 17.2V4l-5.4 2.4z"/><path d="M9.4 4v13.2M14.6 6.4v13.2"/>',
  pin: '<path d="M12 20.4c-1.5-2.4-5.9-5.5-5.9-9.6A5.9 5.9 0 0 1 12 3.4a5.9 5.9 0 0 1 5.9 5.9c0 4.1-4.4 7.2-5.9 9.6z" fill="var(--d-back, #F7C9B1)" stroke="var(--d-ink, #BE5330)" stroke-width="1.3" stroke-linejoin="round"/><circle cx="12" cy="9.3" r="1.9" fill="#fff" opacity=".92" stroke="var(--d-ink, #BE5330)" stroke-width="1.1"/>',
  train: '<rect x="4.6" y="3" width="14.8" height="13.6" rx="4" fill="var(--d-ink)"/><rect x="7" y="5.4" width="10" height="3.2" rx="1.5" fill="#fff" opacity=".94"/><circle cx="8.8" cy="13.7" r="1.25" fill="#fff"/><circle cx="15.2" cy="13.7" r="1.25" fill="#fff"/><path d="M8.2 16.4h7.6" stroke="var(--d-ink)" stroke-width="1.9" stroke-linecap="round"/><path d="M8.9 17.3 7.4 20.2M15.1 17.3l1.5 2.9" stroke="var(--d-ink)" stroke-width="1.7" stroke-linecap="round"/>',
  shopping: '<path d="M6.1 8.4h11.8l-1.05 9.4a2.3 2.3 0 0 1-2.3 2.05H9.45A2.3 2.3 0 0 1 7.15 17.8z" fill="var(--d-ink)"/><path d="M9.3 8.4V6.9a2.7 2.7 0 0 1 5.4 0v1.5" stroke="var(--d-ink)" stroke-width="1.8" stroke-linecap="round"/><rect x="8.85" y="11.7" width="6.3" height="4.1" rx="1.2" fill="#fff" opacity=".94"/><path d="M10.6 13.1h2.8" stroke="var(--d-ink)" stroke-width=".95" opacity=".38" stroke-linecap="round"/>',
  hotel: '<path d="M12 3.1 4.6 6.9v12.6h14.8V6.9z" fill="var(--d-ink)"/><path d="M9.4 19.5v-5.2a1.1 1.1 0 0 1 1.1-1.1h3a1.1 1.1 0 0 1 1.1 1.1v5.2" fill="#fff" opacity=".94"/><path d="M7.7 10.7h2.4M13.9 10.7h2.4" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".94"/>',
  wine: '<path d="M9.9 3h4.2v3.4c0 1.5 1.05 2 1.05 3.5v8.3a2.1 2.1 0 0 1-2.1 2.1h-2.1a2.1 2.1 0 0 1-2.1-2.1v-8.3c0-1.5 1.05-2 1.05-3.5z" fill="var(--d-ink)"/><rect x="10.1" y="10.7" width="3.8" height="4.9" rx=".9" fill="#fff" opacity=".94"/><path d="M10.5 5.2h3" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".65"/>',
  food: '<ellipse cx="8.1" cy="6.9" rx="2.5" ry="3.3" fill="var(--d-ink)"/><rect x="7.3" y="9.7" width="1.6" height="10.5" rx=".8" fill="var(--d-ink)"/><path d="M14.3 3.3v3.3M16.3 3.3v3.3M18.3 3.3v3.3" stroke="var(--d-ink)" stroke-width="1.4" stroke-linecap="round"/><path d="M14.3 6.4h4c0 1.7-.9 2.7-2 3v10.6" stroke="var(--d-ink)" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
  cafe: '<path d="M5.4 8.4h10.4v4.4a4.2 4.2 0 0 1-4.2 4.2H9.6a4.2 4.2 0 0 1-4.2-4.2z" fill="var(--d-ink)"/><path d="M15.8 9.6h1.5a2 2 0 0 1 0 4h-1.5" stroke="var(--d-ink)" stroke-width="1.6" fill="none"/><path d="M4.4 20.2h12" stroke="var(--d-ink)" stroke-width="1.7" stroke-linecap="round"/><path d="M8.6 5.6c0-.8.7-1.1.7-1.9M11.6 5.6c0-.8.7-1.1.7-1.9" stroke="var(--d-ink)" stroke-width="1.3" stroke-linecap="round" opacity=".55"/>',
  walk: '<circle cx="13.2" cy="4.6" r="1.8" fill="var(--d-ink)"/><path d="M11 20.4l1.4-5.2-2-2 .7-4 2.6 1.6 2.1 2.2" stroke="var(--d-ink)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M12.4 15.2l2.8 2.4.7 2.8" stroke="var(--d-ink)" stroke-width="1.7" stroke-linecap="round" fill="none"/>',
  bus: '<rect x="4.6" y="4" width="14.8" height="12.6" rx="3" fill="var(--d-ink)"/><rect x="6.8" y="6.4" width="10.4" height="3.6" rx="1.3" fill="#fff" opacity=".94"/><circle cx="8.8" cy="14" r="1.2" fill="#fff"/><circle cx="15.2" cy="14" r="1.2" fill="#fff"/><path d="M8.4 17.2 7.2 20.4M15.6 17.2l1.2 3.2" stroke="var(--d-ink)" stroke-width="1.6" stroke-linecap="round"/>',
  taxi: '<path d="M4.4 15.4h15.2v-3.1a2 2 0 0 0-1.4-1.9l-1.5-.5-1.3-2.2H8.6L7.3 9.9l-1.5.5a2 2 0 0 0-1.4 1.9z" fill="var(--d-ink)"/><rect x="6.6" y="11.4" width="10.8" height="2.6" rx=".9" fill="#fff" opacity=".9"/><circle cx="8" cy="16.4" r="1.5" fill="var(--d-ink)"/><circle cx="16" cy="16.4" r="1.5" fill="var(--d-ink)"/>',
  ferry: '<path d="M4.6 12.6h14.8l-2 5.4a2 2 0 0 1-1.9 1.3H8.5a2 2 0 0 1-1.9-1.3z" fill="var(--d-ink)"/><path d="M8.2 12.4V6.6h7.6v5.8" stroke="var(--d-ink)" stroke-width="1.6" fill="none"/><path d="M11.8 6.4V3.8" stroke="var(--d-ink)" stroke-width="1.6" stroke-linecap="round"/>',
  cable: '<path d="M4 4.4l16 3.2" stroke="var(--d-ink)" stroke-width="1.5" stroke-linecap="round"/><path d="M9.4 6.6l-1.6 4.2M14.6 7.6l1.6 3.2" stroke="var(--d-ink)" stroke-width="1.4" stroke-linecap="round"/><rect x="6.4" y="11" width="11.2" height="8.4" rx="2.2" fill="var(--d-ink)"/><rect x="8.6" y="13.2" width="6.8" height="3.2" rx="1" fill="#fff" opacity=".94"/>',
  compass: '<circle cx="12" cy="12" r="8.2" stroke="var(--d-ink)" stroke-width="1.6" fill="none"/><path d="m9 15 2.1-4.2L15 9l-2.1 4.2z" fill="var(--d-ink)"/>',
  share: '<path d="M12 15.4V4.2M8.4 7.6 12 4l3.6 3.6"/><path d="M5.6 12.4v6.2a1.6 1.6 0 0 0 1.6 1.6h9.6a1.6 1.6 0 0 0 1.6-1.6v-6.2"/>',
  cloud: '<path d="M7.6 18.6h9.2a3.2 3.2 0 0 0 .2-6.4 4.6 4.6 0 0 0-8.8.7 2.9 2.9 0 0 0-.6 5.7z"/><path d="M12 11.6V8.2M10.4 9.6 12 8l1.6 1.6"/>',
  users: '<circle cx="9" cy="8.4" r="3"/><path d="M3.6 19.4c.3-3.1 2.7-4.8 5.4-4.8s5.1 1.7 5.4 4.8"/><path d="M15.6 5.9a2.9 2.9 0 0 1 0 5.4M17.4 14.9c1.6.5 2.8 1.8 3 4.1"/>',
  clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.6V12l3 1.8"/>',
  wallet: '<rect x="4" y="6.4" width="16" height="12" rx="2.6"/><path d="M4 9.6h16"/><circle cx="16.2" cy="14.6" r="1.1" fill="currentColor" stroke="none"/>',
  close: '<path d="M6.4 6.4l11.2 11.2M17.6 6.4 6.4 17.6"/>',
  plus: '<path d="M12 5.4v13.2M5.4 12h13.2"/>',
  chevron: '<path d="M9.5 6.5 15 12l-5.5 5.5"/>'
};

export function iconSvg(name, cls = "ic", size) {
  const body = ICONS[name] || ICONS.pin;
  const sz = size ? ` style="width:${size}px;height:${size}px;"` : "";
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${sz}>${body}</svg>`;
}

/* ---------- 장소 종류 → 듀오톤 뱃지 ---------- */
export function placeKindOf(it) {
  const it0 = it || {};
  const p = [it0.place, it0.type, it0.category, (it0.badges || []).join(" ")].filter(Boolean).join(" ");
  if (it0.autoCard || /🏨/.test(String(it0.place || ""))) return "hotel";
  if (/와인|주류|세븐일레븐|편의점|마트/.test(p)) return "wine";
  if (/페리|선착장|유람선|크루즈/.test(p)) return "ferry";
  if (/스카이캡슐|해변열차|블루라인|케이블|삭도/.test(p)) return "cable";
  if (/호텔|숙소|체크인|체크아웃|게스트하우스|펜션/.test(p)) return "hotel";
  if (/KTX|SRT|기차|열차|전철|지하철|역|수인분당/.test(p)) return "train";
  if (/버스|터미널/.test(p)) return "bus";
  if (/택시/.test(p)) return "taxi";
  if (/카페|커피|디저트|베이커리|빵집/.test(p)) return "cafe";
  if (/식당|맛집|국밥|피자|떡볶이|시장|국수|정식|고기|술집|이자카야|포차/.test(p)) return "food";
  if (/쇼핑|아울렛|몰|상가|마켓/.test(p)) return "shopping";
  if (/→|출발|도착|이동|물품보관/.test(p)) return "compass";
  if (/산책|해변|공원|전망대|해수욕장|길/.test(p)) return "walk";
  return "pin";
}

export function placeBadgeHtml(it, size = "") {
  const kind = typeof it === "string" ? it : placeKindOf(it);
  const icon = ICONS[kind] ? kind : "pin";
  return `<span class="icbadge duo-${icon}${size ? " icbadge-" + size : ""}">${iconSvg(icon, "ic2")}</span>`;
}

// 이동수단 → 작은 아이콘 (홈 이동 칩)
export function moveKindOf(mode) {
  const m = String(mode || "");
  if (/택시/.test(m)) return "taxi";
  if (/버스|급행/.test(m)) return "bus";
  if (/해변열차|스카이캡슐/.test(m)) return "cable";
  if (/페리|선박/.test(m)) return "ferry";
  if (/KTX|열차|기차|전철|지하철|호선|분당|ITX|SRT/.test(m)) return "train";
  return "walk";
}

// 날씨 이모지 → 작은 라인 아이콘 (해/구름/비/눈)
export function weatherGlyphSvg(emoji) {
  const e = String(emoji || "");
  if (/☀|🌞/.test(e)) return '<svg class="wx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>';
  if (/🌧|☔|🌦/.test(e)) return '<svg class="wx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M7 14.6h9.4a2.9 2.9 0 0 0 .2-5.8 4.2 4.2 0 0 0-8 .6A2.7 2.7 0 0 0 7 14.6z"/><path d="M8.6 17.4l-.8 2.4M12 17.4l-.8 2.4M15.4 17.4l-.8 2.4"/></svg>';
  if (/❄/.test(e)) return '<svg class="wx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M12 3.4v17.2M4.6 7.7l14.8 8.6M19.4 7.7 4.6 16.3"/></svg>';
  return '<svg class="wx-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M7.4 18.4h9.6a3.1 3.1 0 0 0 .2-6.2 4.4 4.4 0 0 0-8.4.7 2.8 2.8 0 0 0-.4 5.5z"/><path d="M16.6 6.2a3.2 3.2 0 0 1 3 2.2"/></svg>';
}
