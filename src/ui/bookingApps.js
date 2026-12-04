// @module src/ui/bookingApps.js
// 예약 앱 바로가기 · 앱 동기화 안내
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { COUNTRY_PRESETS, getCountryPreset } from "../config/presets.js";
import { escapeAttr } from "../utils/format.js";
import { resetScrollToTop } from "./tabs.js";



/* =====================================================================
   해외여행 체크 강조: 상단 배너 · 하단 탭 배지 · 체크 탭 요건 카드
   ===================================================================== */
export function pendingRequiredCount() {
  return (state.checklist || []).filter(c => !c.done && /^(🚨|📱)/.test(c.group || "")).length;
}

export function jumpToChecklist() {
  const btn = document.querySelector('.nav-btn[data-tab="checklist"]');
  if (btn) btn.click();
  resetScrollToTop();
}

export const DOMESTIC_APP_LINKS_HTML = [
  '<div class="row">',
  '  <a class="btn btn-soft" style="flex:1;text-decoration:none;" href="https://app.catchtable.co.kr/" target="_blank">캐치테이블 (맛집 예약)</a>',
  '  <a class="btn btn-soft" style="flex:1;text-decoration:none;" href="https://www.tabling.co.kr/" target="_blank">테이블링 (웨이팅)</a>',
  '</div>',
  '<div class="row" style="margin-bottom:0;">',
  '  <a class="btn btn-soft" style="flex:1;text-decoration:none;" href="https://www.letskorail.com/" target="_blank">코레일 (KTX)</a>',
  '  <a class="btn btn-soft" style="flex:1;text-decoration:none;" href="https://www.bluelinepark.com/" target="_blank">블루라인파크</a>',
  '</div>'
].join("");
export const DOMESTIC_APP_LINKS_TITLE = "📱 줄서기 · 예매 앱 바로가기";

/* =====================================================================
   🔄 일정 동기화 — 일정·예약에서 '예매·줄서기가 필요한 항목'만 골라 앱 바로가기 만들기
   ===================================================================== */
export const APP_LINKS = {
  korail: { icon: "🚆", name: "코레일톡 예매", url: "https://www.letskorail.com/" },
  srt: { icon: "🚄", name: "SRT 예매", url: "https://etk.srail.kr/" },
  skyscanner: { icon: "✈️", name: "항공사·스카이스캐너", url: "https://www.skyscanner.co.kr/" },
  blueline: { icon: "🚋", name: "블루라인파크 예매", url: "https://www.bluelinepark.com/" },
  catchtable: { icon: "🍽️", name: "캐치테이블", url: "https://app.catchtable.co.kr/" },
  tabling: { icon: "⏳", name: "테이블링", url: "https://www.tabling.co.kr/" },
  klook: { icon: "🎟️", name: "클룩", url: "https://www.klook.com/ko/" },
  kkday: { icon: "🎫", name: "KKday", url: "https://www.kkday.com/ko/" }
};
export const OFFICIAL_TICKET_SITES = [
  { re: /오페라하우스|opera\s*house/i, name: "시드니 오페라하우스 공식", url: "https://www.sydneyoperahouse.com/" },
  { re: /시닉월드|scenic\s*world/i, name: "시닉월드 공식", url: "https://www.scenicworld.com.au/" },
  { re: /팀랩|team\s*lab/i, name: "팀랩 공식", url: "https://www.teamlab.art/" },
  { re: /유니버설|universal/i, name: "유니버설 스튜디오", url: "https://www.usj.co.jp/" },
  { re: /타워아이|전망대|skydeck|observation/i, name: "전망대·타워 공식 예매", url: "https://www.klook.com/ko/" }
];
export let appSyncAt = null;

export function appSyncStamp(d) {
  const dt = d instanceof Date ? d : new Date(d);
  if (isNaN(dt)) return "";
  const p = n => String(n).padStart(2, "0");
  return `${dt.getMonth() + 1}/${dt.getDate()} ${p(dt.getHours())}:${p(dt.getMinutes())}`;
}

// 일정·예약에서 예매·줄서기가 필요한 항목만 추려 서비스별로 묶기
export function collectRequiredBookingApps() {
  const raw = [];
  const add = (icon, base, url, name, why) => {
    if (!url) return;
    raw.push({ icon, base, url, name: name || "", why: why || "" });
  };
  const shortName = s => String(s || "")
    .replace(/[（(][^)）]*[)）]/g, " ")
    .replace(/\s*(체크인|체크아웃|출발|도착|예약)\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 22);
  const overseas = state.meta?.tripType === "overseas";

  // 1) 예약 내역 — 교통편·숙소
  (state.bookings || []).forEach(b => {
    if (!b) return;
    const nm = shortName(b.name || b.mode || "예약");
    if (b.type === "transit") {
      const md = String(b.mode || "");
      if (/SRT/.test(md)) add(APP_LINKS.srt.icon, APP_LINKS.srt.name, APP_LINKS.srt.url, nm, `교통편 예약 · ${nm}`);
      else if (/항공/.test(md)) add(APP_LINKS.skyscanner.icon, APP_LINKS.skyscanner.name, APP_LINKS.skyscanner.url, nm, `항공편 예약 · ${nm}`);
      else if (/기차|KTX|시외|고속/.test(md)) add(APP_LINKS.korail.icon, APP_LINKS.korail.name, APP_LINKS.korail.url, nm, `교통편 예약 · ${nm}`);
    }
    if (b.type === "hotel" && b.url) add("🏨", "숙소 예약 페이지", b.url, nm, `숙소 예약 링크 · ${nm}`);
  });

  // 2) 일정 항목 — 배지·메모·이동수단 글에서 예매·줄서기 신호 찾기
  (state.days || []).forEach(d => (d.items || []).forEach(it => {
    const place = String(it.place || "").trim();
    if (!place) return;
    const name = shortName(place);
    const placeHay = `${place} ${(it.badges || []).join(" ")}`;
    const hay = `${placeHay} ${it.memo || ""} ${it.moveMode || ""}`;
    let matched = false;
    const hit = (icon, base, url, why) => { matched = true; add(icon, base, url, name, why); };

    // 기차 (해변열차·스카이캡슐은 블루라인파크 쪽이라 제외)
    if (/SRT/.test(placeHay)) hit(APP_LINKS.srt.icon, APP_LINKS.srt.name, APP_LINKS.srt.url, `${name} 예매`);
    else if (/KTX|기차|무궁화|ITX|열차/.test(placeHay) && !/해변열차|스카이캡슐|블루라인/.test(placeHay)) hit(APP_LINKS.korail.icon, APP_LINKS.korail.name, APP_LINKS.korail.url, `${name} 예매`);

    // 해운대 블루라인파크 (해변열차·스카이캡슐)
    if (/블루라인|스카이캡슐|해변열차/.test(hay)) hit(APP_LINKS.blueline.icon, APP_LINKS.blueline.name, APP_LINKS.blueline.url, `${name} 예약`);

    // 웨이팅·줄서기 맛집
    if (/캐치테이블/.test(hay)) hit(APP_LINKS.catchtable.icon, APP_LINKS.catchtable.name, APP_LINKS.catchtable.url, `${name} 원격 줄서기`);
    if (/테이블링/.test(hay)) {
      if (matched) add(APP_LINKS.tabling.icon, APP_LINKS.tabling.name, APP_LINKS.tabling.url, name, `${name} 웨이팅`);
      else hit(APP_LINKS.tabling.icon, APP_LINKS.tabling.name, APP_LINKS.tabling.url, `${name} 웨이팅`);
    } else if (!/캐치테이블/.test(hay) && /웨이팅|줄서기|원격대기|예약 권장/.test(hay)) {
      hit(APP_LINKS.catchtable.icon, APP_LINKS.catchtable.name, APP_LINKS.catchtable.url, `${name} 웨이팅`);
      add(APP_LINKS.tabling.icon, APP_LINKS.tabling.name, APP_LINKS.tabling.url, name, `${name} 웨이팅`);
    }

    // 해외 입장권·투어 / 국내 기타 예매
    if (overseas) {
      OFFICIAL_TICKET_SITES.forEach(site => {
        if (site.re.test(hay)) hit("🎟️", site.name, site.url, `${name} 입장권`);
      });
      if (/투어|입장권|티켓|예매|예약 필수|전망대|크루즈|공연|액티비티/.test(hay)) {
        if (matched) add(APP_LINKS.klook.icon, APP_LINKS.klook.name, APP_LINKS.klook.url, name, `${name} 입장권·투어`);
        else hit(APP_LINKS.klook.icon, APP_LINKS.klook.name, APP_LINKS.klook.url, `${name} 입장권·투어`);
        add(APP_LINKS.kkday.icon, APP_LINKS.kkday.name, APP_LINKS.kkday.url, name, `${name} 입장권·투어`);
      }
    } else if (!matched && /예매|예약 필수|입장권|티켓/.test(placeHay)) {
      add("🔎", `${name} 예매 검색`, `https://search.naver.com/search.naver?query=${encodeURIComponent(`${name} 예매`)}`, name, `${name} 예매처 검색`);
    }
  }));

  // 같은 서비스는 한 번만 — 항목 이름은 버튼에 이어 붙인다
  const merged = new Map();
  raw.forEach(r => {
    const prev = merged.get(r.url);
    if (!prev) {
      merged.set(r.url, { icon: r.icon, base: r.base, url: r.url, names: r.name ? [r.name] : [], why: r.why });
      return;
    }
    if (r.name && !prev.names.includes(r.name)) prev.names.push(r.name);
    if (!prev.why && r.why) prev.why = r.why;
  });
  return [...merged.values()].map(e => ({
    icon: e.icon,
    url: e.url,
    why: e.why,
    label: e.names.length
      ? `${e.base} · ${e.names.slice(0, 2).join(", ")}${e.names.length > 2 ? ` 외 ${e.names.length - 2}` : ""}`
      : e.base
  }));
}

export function renderBookingAppLinks() {
  const box = document.getElementById("booking-apps-links");
  if (!box) return;
  const overseas = state.meta?.tripType === "overseas";
  const entries = collectRequiredBookingApps();
  const parts = [];
  if (overseas) {
    const preset = getCountryPreset(state.meta.country) || COUNTRY_PRESETS["기타"];
    const links = preset.links || [];
    if (links.length) {
      parts.push(`<div class="row" style="margin-bottom:6px;flex-wrap:wrap;">`
        + links.map(l => `<a class="btn btn-soft" style="flex:1 1 46%;text-decoration:none;font-size:12px;text-align:center;" href="${escapeAttr(l.url)}" target="_blank" rel="noopener">${escapeAttr(l.label)}</a>`).join("")
        + `</div>`);
    }
  }
  if (entries.length) {
    parts.push(`<div style="font-size:11px;font-weight:800;color:var(--ocean-dark);margin:0 0 4px;">🎫 일정에서 찾은 예매·줄서기 ${entries.length}곳</div>`);
    parts.push(`<div class="row" style="margin-bottom:0;flex-wrap:wrap;">`
      + entries.map(e => `<a class="btn btn-soft" style="flex:1 1 46%;text-decoration:none;font-size:11.5px;text-align:left;line-height:1.35;" href="${escapeAttr(e.url)}" target="_blank" rel="noopener" title="${escapeAttr(e.why || e.label)}"><span style="min-width:0;">${e.icon} ${escapeAttr(e.label)}</span></a>`).join("")
      + `</div>`);
  } else if (overseas) {
    parts.push(`<div style="font-size:11.5px;color:var(--muted);line-height:1.5;">일정에서 예매·줄서기 항목을 아직 찾지 못했어요. 입국·결제 바로가기만 표시 중이에요.</div>`);
  } else {
    // 🚫 빈 여행·기본값에 부산 고정 앱(블루라인파크 등)이 뜨지 않게 — 실제 일정에 있을 때만 모은다
    const hasAnyItem = (state.days || []).some(d => (d.items || []).length > 0);
    parts.push(hasAnyItem
      ? `<div style="font-size:11.5px;color:var(--muted);line-height:1.5;">지금 일정에는 예매·줄서기가 필요한 항목이 없어요. 카드 배지나 메모에 ‘예매·예약 필수·웨이팅’을 적으면 🔄 일정 동기화 때 바로 잡아냅니다.</div>`
      : `<div style="font-size:11.5px;color:var(--muted);line-height:1.5;">일정에 예매가 필요한 장소를 추가하면 바로가기가 자동으로 모입니다.</div>`);
  }
  box.innerHTML = parts.join("");
  const stEl = document.getElementById("app-sync-status");
  if (stEl) {
    stEl.textContent = entries.length
      ? `✓ 예매·줄서기 필요한 곳 ${entries.length}곳을 일정·예약에서 찾았어요${appSyncAt ? ` · ${appSyncStamp(appSyncAt)} 동기화` : ""}`
      : "일정·예약을 보고 예매·줄서기가 필요한 항목의 앱만 모아 둡니다.";
  }
}

export function syncBookingApps() {
  const btn = document.getElementById("app-sync-btn");
  const label = (btn && btn.dataset.defaultLabel) || "🔄 일정 동기화";
  if (btn) { btn.disabled = true; btn.textContent = "⏳ 맞추는 중"; }
  appSyncAt = new Date();
  renderBookingAppLinks();
  const box = document.getElementById("booking-apps-links");
  if (box) {
    box.classList.add("app-sync-flash");
    setTimeout(() => box.classList.remove("app-sync-flash"), 1000);
  }
  setTimeout(() => {
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }, 500);
}

export function openAppSyncHelp() {
  const m = document.getElementById("app-sync-help-modal");
  if (m) m.classList.add("open");
}

export function closeAppSyncHelp() {
  const m = document.getElementById("app-sync-help-modal");
  if (m) m.classList.remove("open");
}

export function renderOverseasEmphasis() {
  const overseas = state.meta?.tripType === "overseas";
  const banner = document.getElementById("overseas-banner");
  const box = document.getElementById("chk-overseas-box");
  const badge = document.getElementById("nav-check-badge");
  const navBtn = document.querySelector('.nav-btn[data-tab="checklist"]');
  const appTitle = document.getElementById("booking-apps-title");
  const appLinks = document.getElementById("booking-apps-links");
  if (!overseas) {
    if (banner) banner.classList.add("hidden");
    if (box) box.innerHTML = "";
    if (badge) badge.style.display = "none";
    if (navBtn) navBtn.classList.remove("has-alert");
    if (appTitle) appTitle.textContent = DOMESTIC_APP_LINKS_TITLE;
    renderBookingAppLinks();
    return;
  }
  const preset = getCountryPreset(state.meta.country) || COUNTRY_PRESETS["기타"];
  const country = state.meta.country || "해외";
  const left = pendingRequiredCount();
  const urgentLeft = (state.checklist || []).filter(c => !c.done && c.urgent).length;
  if (appTitle) appTitle.textContent = "📱 입국·결제 바로가기";
  renderBookingAppLinks();
  if (banner) {
    banner.classList.remove("hidden");
    banner.classList.toggle("ok", left === 0);
    document.getElementById("ob-ico").textContent = preset.flag || "✈️";
    document.getElementById("ob-title").textContent = `${country} 출국 필수 체크 ${left === 0 ? "완료" : `· ${left}개 남았어요`.trim()}`;
    document.getElementById("ob-sub").textContent = left === 0
      ? `${preset.entry} 준비 끝 — 좋아요!`
      : `${preset.entry} · ${preset.passport}`;
    document.getElementById("ob-count").textContent = left === 0 ? "✓" : String(left);
  }
  if (badge) {
    badge.style.display = urgentLeft > 0 ? "flex" : "none";
    badge.textContent = urgentLeft;
  }
  if (navBtn) navBtn.classList.toggle("has-alert", urgentLeft > 0);
  if (box) {
    box.innerHTML = `
          <div class="card" style="border-color:#fecaca;background:linear-gradient(135deg,#fff5f5 0%,#ffffff 70%);">
            <div style="display:flex;align-items:center;gap:6px;font-size:13.5px;font-weight:800;color:#b91c1c;">
              <span style="font-size:17px;">${preset.flag}</span> ${country} 입국 필수 요건
            </div>
            <div style="margin-top:8px;font-size:12.5px;color:#7c2d12;line-height:1.5;">
              <div class="req-line"><b>입국</b><span>${preset.entry}</span></div>
              <div class="req-line"><b>여권</b><span>${preset.passport}</span></div>
              <div class="req-line"><b>통신</b><span>${preset.comms}</span></div>
            </div>
            <div style="margin-top:8px;font-size:11.5px;color:#9a3412;line-height:1.55;">
              ${(preset.notes || []).map(n => `· ${n}`).join("<br>")}
            </div>
            <div style="margin-top:8px;font-size:11.5px;font-weight:700;color:${left === 0 ? "var(--success)" : "var(--danger)"};">
              ${left === 0 ? "✓ 출국 필수·통신·결제 항목을 모두 완료했어요." : `아직 ${left}개 남았어요 — 아래 🚨·📱 그룹을 확인해 주세요.`}
            </div>
          </div>`;
  }
}