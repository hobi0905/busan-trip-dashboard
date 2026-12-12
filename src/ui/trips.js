// @module src/ui/trips.js
// 내 여행 · 새 여행 만들기 · 국내/해외 선택 · 삭제/나가기
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { DEFAULT_DATA, DEFAULT_SB, STORAGE_KEY, deletedKeyFor, tripsKeyFor } from "../config/constants.js";
import { COUNTRY_PRESETS, SAMPLE_TRIP_LIST, getCountryPreset } from "../config/presets.js";
import { toLocalIso } from "../utils/date.js";
import { urlTripParam } from "../state/appState.js";
import { getLocalKey, isHost, saveState } from "../state/store.js";
import { escapeAttr } from "../utils/format.js";
import { addTransportBookingAlert } from "../domain/bookingAlerts.js";
import { renderHeader } from "./header.js";
import { askDangerConfirm } from "./modals.js";
import { buildOverseasWeatherSeed, refreshCityWeather } from "./weather.js";
import { buildOverseasChecklist } from "./checklist.js";
import { getShareUrl, isUrlTripEntry, openProfileModal, openUrlTripForProfile, updateAccessGate } from "./profile.js";
import { sha256 } from "../utils/crypto.js";
import { checkTripGoneGate, pushToCloud, setSyncStatus, startSupabase, switchTrip } from "../state/cloudSync.js";
import { resetScrollToTop } from "./tabs.js";
import { resetRecommendState } from "./recommend.js";
import { prepareRouletteForSetup } from "./roulette.js";
import { renderAll } from "../main.js";



/* =====================================================================
   국내 / 해외 선택 → 새 여행 만들기
   ===================================================================== */
export let selectedOverseasCountry = "호주";

export function openTripTypeModal() {
  document.getElementById("trip-type-modal").classList.add("open");
  document.getElementById("welcome-host-modal")?.classList.remove("open");
}
export function closeTripTypeModal(reopenGate = true) {
  document.getElementById("trip-type-modal").classList.remove("open");
  if (reopenGate) setTimeout(() => { try { updateAccessGate(); } catch {} }, 30);
}

export function pickTripType(type) {
  closeTripTypeModal(false);
  if (type === "overseas") { openOverseasSetupModal(); return; }
  openNewTripSetupModal(false);
}

export function renderCountryChips() {
  const box = document.getElementById("os-country-chips");
  if (!box) return;
  box.innerHTML = Object.keys(COUNTRY_PRESETS).map(k => {
    const p = COUNTRY_PRESETS[k];
    const active = k === selectedOverseasCountry;
    return `<button type="button" class="country-chip ${active ? "active" : ""}" onclick="selectOverseasCountry('${k}')">${p.flag} ${p.short}</button>`;
  }).join("");
}

export function selectOverseasCountry(name) {
  selectedOverseasCountry = name;
  renderCountryChips();
  renderOverseasPreview();
}

export function renderOverseasPreview() {
  const isCustom = selectedOverseasCountry === "기타";
  const row = document.getElementById("os-custom-row");
  if (row) row.style.display = isCustom ? "flex" : "none";
  const customName = (document.getElementById("os-country-custom")?.value || "").trim();
  const p = (isCustom ? getCountryPreset(customName || "기타") : getCountryPreset(selectedOverseasCountry)) || COUNTRY_PRESETS["기타"];
  const box = document.getElementById("os-country-preview");
  if (!box) return;
  const flag = isCustom ? "🌍" : p.flag;
  const count = (p.groups || []).reduce((a, g) => a + (g.items || []).length, 0);
  box.innerHTML = `
        <div style="font-weight:800;font-size:12px;color:#9a3412;margin-bottom:2px;">${flag} ${isCustom ? (customName || "직접 입력") : selectedOverseasCountry} 필수 준비</div>
        <div class="req-line"><b>입국</b><span>${p.entry}</span></div>
        <div class="req-line"><b>여권</b><span>${p.passport}</span></div>
        <div class="req-line"><b>통신</b><span>${p.comms}</span></div>
        <div style="margin-top:6px;font-size:11px;color:#b45309;">체크리스트에 ${count}개 항목이 자동으로 들어갑니다.</div>`;
}

export function openOverseasSetupModal() {
  renderCountryChips();
  const today = new Date();
  const s = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 21);
  const e = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 25);
  document.getElementById("os-title").value = "";
  document.getElementById("os-start").value = toLocalIso(s);
  document.getElementById("os-end").value = toLocalIso(e);
  document.getElementById("os-travelers").value = "2";
  document.getElementById("os-country-custom").value = "";
  renderOverseasPreview();
  prepareRouletteForSetup("overseas");
  document.getElementById("overseas-setup-modal").classList.add("open");
}
export function closeOverseasSetupModal() {
  document.getElementById("overseas-setup-modal").classList.remove("open");
  setTimeout(() => { try { updateAccessGate(); } catch {} }, 30);
}

export function buildOverseasAlerts(preset, startDate) {
  const s = new Date(startDate + "T00:00:00");
  const at = (daysBefore, hhmm) => {
    const d = new Date(s.getFullYear(), s.getMonth(), s.getDate() - daysBefore);
    return `${toLocalIso(d)}T${hhmm || "10:00"}`;
  };
  const fmtTime = (dt) => {
    const d = new Date(dt);
    const wd = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}(${wd}) ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const out = [];
  if (preset?.entryAlert) {
    const dt = at(preset.entryAlert.daysBefore, "10:00");
    out.push({ id: "ov-a1", title: preset.entryAlert.title, datetime: dt, displayTime: fmtTime(dt), desc: preset.entryAlert.desc, offsets: ["1d", "1h"] });
  }
  const ins = at(14, "20:00");
  out.push({ id: "ov-a2", title: "여행자보험 가입 · eSIM 준비", datetime: ins, displayTime: fmtTime(ins), desc: "출발 2주 전 — 보험 증권과 eSIM 설치 QR 저장", offsets: ["1d", "1h"] });
  const fx = at(7, "20:00");
  out.push({ id: "ov-a3", title: "해외결제 카드·트래블월렛 충전", datetime: fx, displayTime: fmtTime(fx), desc: "출발 1주 전 — 현지 통화 충전, 카드 해외결제 한도 확인", offsets: ["1d"] });
  const pk = at(2, "20:00");
  out.push({ id: "ov-a4", title: "여권·입국허가 최종 점검", datetime: pk, displayTime: fmtTime(pk), desc: "출발 2일 전 — 여권 6개월, 승인 메일, 어댑터·보조배터리", offsets: ["1d", "1h", "10m"] });
  return out;
}

export async function createOverseasTrip() {
  const isCustom = selectedOverseasCountry === "기타";
  let country = selectedOverseasCountry;
  if (isCustom) {
    country = (document.getElementById("os-country-custom").value || "").trim();
    if (!country) return alert("국가명을 입력해 주세요.");
  }
  const startDate = document.getElementById("os-start").value;
  const endDate = document.getElementById("os-end").value;
  const travelers = Math.max(1, Number(document.getElementById("os-travelers").value) || 2);
  const outMode = document.getElementById("os-out-mode")?.value || "비행기";
  const inMode = document.getElementById("os-in-mode")?.value || "비행기";
  if (!startDate || !endDate || endDate < startDate) return alert("여행 날짜를 올바르게 선택해 주세요.");
  const nights = Math.max(1, Math.round((new Date(endDate + "T00:00:00") - new Date(startDate + "T00:00:00")) / 86400000));
  const preset = getCountryPreset(country);
  const title = (document.getElementById("os-title").value || "").trim() || `${country} ${nights}박 ${nights + 1}일`;
  const newId = "trip-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 5);
  const days = buildDateRangeDays(startDate, endDate, country);
  if (preset.defaultCityLabel) {
    days.forEach(d => {
      d.city = preset.defaultCity;
      d.cityLabel = preset.defaultCityLabel;
      d.area = preset.defaultCityLabel;
      d.areaDetail = "";
      d.subtitle = `${preset.defaultCityLabel} ${d.day}일차`;
    });
  }
  state = {
    meta: {
      title,
      destination: `${country}${preset.defaultCityLabel ? ` (${preset.defaultCityLabel})` : ""}`,
      startDate, endDate, travelers,
      tripType: "overseas", country, countryCode: preset.code || "",
      hostId: myProfile.id, themeColor: "#c85a32",
      transportOut: outMode,
      transportIn: inMode,
      note: `${country} 해외여행 · ${preset.entry}`
    },
    days,
    expenses: [],
    weather: buildOverseasWeatherSeed(days, preset),
    bookingAlerts: buildOverseasAlerts(preset, startDate),
    checklist: buildOverseasChecklist(preset),
    members: [],
    joinRequests: []
  };
  currentSyncId = newId;
  currentDay = 1;
  resetRecommendState(); // 새 여행: 이전 여행의 추천 결과·미리보기 초기화
  const outAlert = addTransportBookingAlert(startDate, outMode, "가는 날");
  const inAlert = addTransportBookingAlert(endDate, inMode, "오는 날");
  localStorage.setItem(getLocalKey(), JSON.stringify(state));
  registerMyTrip(currentSyncId, state.meta);
  const u = new URL(location.href);
  u.searchParams.delete("new");
  u.searchParams.delete("invite");
  u.searchParams.set("trip", currentSyncId);
  history.replaceState(null, "", u.toString());
  closeOverseasSetupModal();
  renderAll();
  updateAccessGate();
  document.querySelector('.nav-btn[data-tab="checklist"]')?.click();
  await startSupabase(DEFAULT_SB.url, DEFAULT_SB.key, currentSyncId);
  await pushToCloud(true);
  refreshCityWeather(true);
  const al = [outAlert, inAlert].filter(Boolean);
  if (al.length) setTimeout(() => alert(`⏰ 가는 날·오는 날 교통수단 예매 오픈일 알림을 넣었어요.\n${al.map(r => `· ${r.displayTime} ${r.title}`).join("\n")}`), 150);
}

export async function openSampleTrip(syncId = "au-sydney-4n5d") {
  // 게이트 재평가 없이 바로 예시 여행으로 이동 (모달만 정리)
  closeTripTypeModal(false);
  ["trips-modal", "new-trip-setup-modal", "overseas-setup-modal", "share-modal"].forEach(id => {
    document.getElementById(id)?.classList.remove("open");
  });
  isNewFlow = false;
  const cleanUrl = new URL(location.href);
  cleanUrl.searchParams.delete("new");
  history.replaceState(null, "", cleanUrl.toString());
  await switchTrip(syncId);
  document.querySelector('.nav-btn[data-tab="timeline"]')?.click();
  renderHeader();
  resetScrollToTop();
}

export function openNewTripModal() { openTripTypeModal(); }
export function closeNewTripModal() { document.getElementById("new-trip-modal").classList.remove("open"); }
export async function createNewTrip() {
  const title = document.getElementById("nt-title").value.trim();
  const startDate = document.getElementById("nt-start").value;
  const endDate = document.getElementById("nt-end").value;
  const travelers = Math.max(1, Number(document.getElementById("nt-travelers").value) || 2);
  const pw = document.getElementById("nt-pw").value;
  if (!title || !startDate || !endDate) return alert("여행 이름과 날짜를 입력해 주세요.");

  const newId = "trip-" + Math.random().toString(36).slice(2, 8);
  const passHash = pw ? await sha256(pw) : null;
  currentSyncId = newId;
  state = {
    meta: { title, destination: title, startDate, endDate, travelers, passHash },
    days: [
      { day: 1, date: startDate, label: "1일차", subtitle: "출발", planBTitle: "우천 플랜 B", planBDesc: "실내 코스로 변경", items: [] },
      { day: 2, date: startDate, label: "2일차", subtitle: "주요 일정", planBTitle: "우천 플랜 B", planBDesc: "실내 코스로 변경", items: [] },
      { day: 3, date: endDate, label: "3일차", subtitle: "귀가", planBTitle: "우천 플랜 B", planBDesc: "실내 코스로 변경", items: [] }
    ],
    expenses: [],
    weather: [],
    bookingAlerts: [],
    checklist: []
  };
  if (passHash) sessionStorage.setItem("unlocked_" + currentSyncId, passHash);
  resetRecommendState(); // 새 여행: 이전 여행의 추천 결과·미리보기 초기화
  registerMyTrip(currentSyncId, state.meta);
  history.replaceState(null, "", getShareUrl());
  closeNewTripModal();
  saveState();
  await startSupabase(DEFAULT_SB.url, DEFAULT_SB.key, currentSyncId);
  alert(`새 여행 '${title}'이 개설됐어요! 상단 '공유' 버튼으로 링크를 보낼 수 있습니다.`);
}

export function getMyTrips() {
  try {
    const raw = localStorage.getItem(tripsKeyFor(myProfile.id));
    const list = (raw ? JSON.parse(raw) : []).filter(Boolean);
    if (!list.some(t => t.syncId === DEFAULT_SB.syncId)) {
      list.unshift({
        syncId: DEFAULT_SB.syncId,
        title: DEFAULT_DATA.meta.title,
        startDate: DEFAULT_DATA.meta.startDate,
        endDate: DEFAULT_DATA.meta.endDate,
        locked: false,
        seed: true   // 코드 기본 여행 — 실제로 열어 보기 전에는 '내 여행'으로 치지 않는다
      });
    }
    SAMPLE_TRIP_LIST.forEach(s => {
      if (!list.some(t => t.syncId === s.syncId)) {
        list.push({ ...s, seed: true });
      }
    });
    // 삭제·나간 여행은 코드 기본 목록에서 다시 살아나지 않도록 잘라낸다
    return list.filter(t => t && t.syncId && !isTripTombstoned(t.syncId));
  } catch {
    return [
      { syncId: DEFAULT_SB.syncId, title: DEFAULT_DATA.meta.title, startDate: DEFAULT_DATA.meta.startDate, endDate: DEFAULT_DATA.meta.endDate, locked: false, seed: true },
      ...SAMPLE_TRIP_LIST.map(s => ({ ...s, seed: true }))
    ].filter(t => !isTripTombstoned(t.syncId));
  }
}

// 이 프로필이 실제로 저장해 둔 여행만(기본 목록·샘플 자동 추가 없이)
export function getStoredTrips(profileId) {
  try {
    const raw = localStorage.getItem(tripsKeyFor(profileId || myProfile.id));
    const list = (raw ? JSON.parse(raw) : []).filter(Boolean);
    return list.filter(t => t && t.syncId && !isTripTombstoned(t.syncId));
  } catch { return []; }
}

export function registerMyTrip(syncId, meta, stamp = false) {
  if (isTripTombstoned(syncId)) return; // 삭제·나간 여행은 목록에 다시 올리지 않는다
  const current = getMyTrips();
  const prev = current.find(t => t.syncId === syncId) || {};
  const list = current.filter(t => t.syncId !== syncId);
  list.unshift({
    syncId,
    title: meta?.title || prev.title || syncId,
    startDate: meta?.startDate || prev.startDate || "",
    endDate: meta?.endDate || prev.endDate || "",
    locked: Boolean(meta?.passHash),
    hostId: meta?.hostId || prev.hostId || "",
    updatedAt: stamp ? new Date().toISOString() : (prev.updatedAt || ""),
    lastOpenedAt: prev.lastOpenedAt || "",
    memberRole: prev.memberRole || ""
  });
  localStorage.setItem(tripsKeyFor(myProfile.id), JSON.stringify(list));
}

export function markTripOpened(syncId) {
  try {
    const list = getMyTrips();
    const t = list.find(x => x.syncId === syncId);
    if (t) {
      t.lastOpenedAt = new Date().toISOString();
      localStorage.setItem(tripsKeyFor(myProfile.id), JSON.stringify(list));
    }
  } catch {}
}

export function tripRecencyScore(t) {
  const a = new Date(t.lastOpenedAt || 0).getTime() || 0;
  const b = new Date(t.updatedAt || 0).getTime() || 0;
  return Math.max(a, b);
}

/* 내가 호스트·동반인인 여행 목록(최근 순). 코드 기본 여행·샘플 여행은 내 것이 아니면 뺀다. */
export function myTripPool() {
  return getMyTrips()
    .filter(t => t && t.syncId && t.syncId !== "au-sydney-4n5d" && !t.seed)
    .filter(t => tripRoleOf(t.syncId) !== "guest")
    .sort((a, b) => tripRecencyScore(b) - tripRecencyScore(a));
}

/* ☁️ 내 프로필이 속한 여행(호스트이거나 동반인)을 클라우드에서 찾아 이 기기 목록에 합친다.
   여행 목록은 이 기기에만 있어서, 새 기기·링크·캐시를 지운 뒤 '기존 프로필 불러오기'만 하면
   내 여행이 하나도 안 보이고 코드 기본 여행(부산)으로 떨어져 엉뚱한 입장 요청 창이 떴다. */
export async function syncTripListFromCloud(profileId) {
  const pid = profileId || (myProfile && myProfile.id);
  if (!pid) return [];
  if (!window.supabase) return [];
  let client = sbClient;
  if (!client) {
    try { client = window.supabase.createClient(DEFAULT_SB.url, DEFAULT_SB.key); } catch (e) { return []; }
  }
  const sel = "sync_id,updated_at,meta:data->meta,members:data->members";
  // `data->members` 는 jsonb 배열이라 PostgREST cs(jsonb @>) 필터에 배열을 그대로 넘기면
  // postgrest-js 가 `cs.{[object Object]}` 로 직렬화해 HTTP 400(invalid input syntax for type json)이 난다.
  // 문자열로 넘겨 `cs.[{"id":"…"}]` 가 되게 한다.
  const memberFilter = JSON.stringify([{ id: pid }]);
  const [asHost, asMember] = await Promise.all([
    client.from("trip_dashboards").select(sel).eq("data->meta->>hostId", pid),
    client.from("trip_dashboards").select(sel).contains("data->members", memberFilter),
  ]);
  const rows = [];
  const collect = (res, asMemberRow) => {
    if (res && res.error) { console.warn("cloud trip list", res.error.message); return; }
    ((res && res.data) || []).forEach(r => {
      if (!r || !r.sync_id || /^__profile__:/.test(r.sync_id)) return;
      if (rows.some(x => x.sync_id === r.sync_id)) return;
      rows.push({ ...r, __asMember: asMemberRow });
    });
  };
  collect(asHost, false);
  collect(asMember, true);
  if (!rows.length) return [];
  let stored = [];
  try { stored = JSON.parse(localStorage.getItem(tripsKeyFor(pid)) || "[]").filter(Boolean); } catch { stored = []; }
  const found = [];
  rows.forEach(r => {
    if (isTripTombstoned(r.sync_id)) return;
    const meta = (r.meta && typeof r.meta === "object") ? r.meta : {};
    if (meta.deleted === true) return;
    const idx = stored.findIndex(t => t.syncId === r.sync_id);
    const prev = idx >= 0 ? stored[idx] : {};
    // 동반인으로 찾은 여행은 기기에 여행 데이터가 없어 members 목록을 모른다.
    // 이때 역할을 기억해 두지 않으면 tripRoleOf 가 'guest'로 봐서 내 여행 목록에서 빠진다.
    const meRow = (Array.isArray(r.members) ? r.members : []).find(m => m && m.id === pid);
    const memberRole = r.__asMember ? ((meRow && meRow.role) || "viewer") : "";
    const entry = {
      syncId: r.sync_id,
      title: meta.title || prev.title || r.sync_id,
      startDate: meta.startDate || prev.startDate || "",
      endDate: meta.endDate || prev.endDate || "",
      locked: Boolean(meta.passHash),
      hostId: meta.hostId || prev.hostId || "",
      updatedAt: r.updated_at || prev.updatedAt || "",
      lastOpenedAt: prev.lastOpenedAt || "",
      memberRole,
      seed: false
    };
    if (idx >= 0) stored[idx] = entry; else stored.push(entry);
    found.push(r.sync_id);
  });
  try { localStorage.setItem(tripsKeyFor(pid), JSON.stringify(stored)); } catch {}
  try { renderMyTrips(); renderTripsModalList(); } catch (e) { console.warn(e); }
  return found;
}

/* 내 여행 후보: 클라우드에서 내 여행 목록을 새로 받아 온 뒤 최근 순으로 고른다.
   (다른 기기에서 만든 여행도 보이고, 네트워크가 느리면 기기에 있던 목록으로 바로 넘어간다) */
export async function loadMyTripPool() {
  const local = myTripPool();
  try {
    await Promise.race([
      syncTripListFromCloud(myProfile && myProfile.id),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch (e) { console.warn("cloud trips", e); }
  const pool = myTripPool();
  return pool.length ? pool : local;
}

/* 기존 프로필로 로그인하면 국내/해외 선택 없이 가장 최근 내 여행을 바로 연다 */
export async function openMostRecentTrip() {
  // 링크가 가리키는 여행이 있으면 그 여행이 우선이다(가장 최근 여행으로 튀지 않는다)
  if (isUrlTripEntry()) { await openUrlTripForProfile(); return; }
  isNewFlow = false;
  pendingNewTripSetup = false;
  const cleanUrl = new URL(location.href);
  cleanUrl.searchParams.delete("new");
  cleanUrl.searchParams.delete("invite");
  cleanUrl.searchParams.delete("trip");
  history.replaceState(null, "", cleanUrl.toString());
  const pool = await loadMyTripPool();
  if (!pool.length) { goToFreshStart(); return; }
  await switchTrip(pool[0].syncId);
  document.querySelector('.nav-btn[data-tab="home"]')?.click();
  renderAll();
  updateAccessGate();
}

/* 첫 진입(기본 URL)이 남의 여행(코드 기본 부산 여행 등)에 떨어져 있으면 내 여행으로 데려간다.
   새 기기·캐시 삭제 후 '새로고침 한 번 더' 해야 하던 증상의 원인. */
export let entryTripChecked = false;
export async function maybeOpenMyTripAtBoot(syncId) {
  if (entryTripChecked) return;
  if (syncId !== currentSyncId) return;
  if (urlTripParam || inviteEntryDismissed || isNewFlow) { entryTripChecked = true; return; }
  if (!myProfile || !myProfile.nickname) return;   // 프로필을 정하기 전에는 화면 그대로
  entryTripChecked = true;
  if (tripRoleOf(currentSyncId) !== "guest") return;  // 이미 내 여행·동반인 여행
  try { await syncTripListFromCloud(myProfile.id); } catch (e) { console.warn("boot trips", e); }
  const pool = myTripPool();
  if (!pool.length) return;
  if (pool.some(t => t.syncId === currentSyncId)) return;
  await switchTrip(pool[0].syncId);
  document.querySelector('.nav-btn[data-tab="home"]')?.click();
  renderAll();
  updateAccessGate();
}

/* =====================================================================
   삭제·나가기 — 호스트는 여행 삭제, 동반인은 여행에서 나가기
   ===================================================================== */
export function getTripTombstones() {
  try {
    const raw = localStorage.getItem(deletedKeyFor(myProfile.id));
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(t => t && t.syncId) : [];
  } catch { return []; }
}

export function getTripTombstone(syncId) {
  if (!syncId) return null;
  return getTripTombstones().find(t => t.syncId === syncId) || null;
}

export function isTripTombstoned(syncId) {
  return Boolean(getTripTombstone(syncId));
}

export function addTripTombstone(syncId, kind, title) {
  if (!syncId) return;
  const list = getTripTombstones().filter(t => t.syncId !== syncId);
  list.push({ syncId, kind: kind || "deleted", title: title || "", at: new Date().toISOString(), by: myProfile.id });
  try { localStorage.setItem(deletedKeyFor(myProfile.id), JSON.stringify(list)); } catch {}
}

export function removeTripFromMyTrips(syncId) {
  try {
    const raw = localStorage.getItem(tripsKeyFor(myProfile.id));
    const list = (raw ? JSON.parse(raw) : []).filter(t => t && t.syncId !== syncId);
    localStorage.setItem(tripsKeyFor(myProfile.id), JSON.stringify(list));
  } catch {}
}

// 이 여행을 지금 열어도 되는 상태인가 (삭제·나간 여행은 링크로 들어와도 막힘)
export function isTripUnavailable(syncId) {
  if (!syncId) return false;
  if (isTripTombstoned(syncId)) return true;
  if (syncId !== currentSyncId) return false;
  return Boolean(state && (state.deleted === true || state.meta?.deleted === true));
}

export function tripMetaOf(syncId) {
  if (syncId === currentSyncId && state && state.meta) return state.meta;
  try {
    const raw = localStorage.getItem(STORAGE_KEY + "_" + syncId);
    if (raw) return JSON.parse(raw).meta || {};
  } catch {}
  if (syncId === DEFAULT_SB.syncId) return DEFAULT_DATA.meta || {};
  const sample = SAMPLE_TRIP_LIST.find(s => s.syncId === syncId);
  return sample ? { ...sample } : {};
}

export function tripMembersOf(syncId) {
  if (syncId === currentSyncId) return state.members || [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY + "_" + syncId);
    if (raw) return JSON.parse(raw).members || [];
  } catch {}
  return [];
}

// 목록의 각 여행에서 내 역할: host(내가 만든 여행) / editor·viewer·guest(동반인)
export function tripRoleOf(syncId) {
  const meta = tripMetaOf(syncId) || {};
  const entry = (getMyTrips() || []).find(t => t.syncId === syncId) || {};
  const hostId = meta.hostId || entry.hostId || "";
  if (!hostId) return "host"; // 호스트 정보가 없는 옛 여행·코드 기본 여행은 내 여행으로 본다
  if (hostId === myProfile.id) return "host";
  const me = tripMembersOf(syncId).find(m => m.id === myProfile.id);
  if (me) return me.role || "viewer";
  // 클라우드에서 동반인으로 찾은 여행 — 기기에 여행 데이터가 아직 없어도 역할을 기억해 둔다
  if (entry.memberRole) return entry.memberRole;
  return "guest";
}

export function tripListRowHtml(t) {
  const active = t.syncId === currentSyncId;
  const role = tripRoleOf(t.syncId);
  const isHost = role === "host";
  const icon = t.locked ? "🔒" : "🗺️";
  const id = escapeAttr(t.syncId);
  const title = escapeAttr(t.title || t.syncId);
  const dates = [t.startDate, t.endDate].filter(Boolean).join(" ~ ");
  const roleTag = isHost
    ? '<span class="tag blue" style="font-size:10px;">👑 호스트</span>'
    : '<span class="tag" style="font-size:10px;">🙋 동반인</span>';
  const actionBtn = isHost
    ? `<button class="btn btn-danger btn-sm" style="white-space:nowrap;flex-shrink:0;" onclick="deleteTrip('${id}')" title="이 여행을 삭제">🗑️ 삭제</button>`
    : `<button class="btn btn-soft btn-sm" style="white-space:nowrap;flex-shrink:0;" onclick="leaveTrip('${id}')" title="이 여행에서 나가기">🚪 나가기</button>`;
  return `
        <div class="expense-item" style="padding:8px 0;align-items:center;gap:10px;">
          <div ${active ? "" : `onclick="switchTrip('${id}')"`} style="flex:1;min-width:0;${active ? "" : "cursor:pointer;"}padding-right:6px;">
            <div style="font-size:13.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${icon} ${title} ${active ? '<span class="tag blue">현재</span>' : ""}</div>
            <div style="font-size:11.5px;color:var(--muted);display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:2px;">${roleTag}<span>${dates}</span></div>
          </div>
          <div style="display:flex;align-items:center;flex-shrink:0;">
            ${actionBtn}
          </div>
        </div>
      `;
}

export function tripListHtml(list) {
  if (!list.length) {
    return `<div style="padding:14px 10px;text-align:center;font-size:12.5px;color:var(--muted);">정리된 여행이 없어요.<br>아래 <b>+ 새 여행 만들기</b>로 새 계획을 시작해 보세요.</div>`;
  }
  return list.map(tripListRowHtml).join("");
}

export function renderMyTrips() {
  const el = document.getElementById("my-trips-list");
  if (!el) return;
  el.innerHTML = tripListHtml(getMyTrips());
}

// 호스트가 지운 여행이 클라우드에서 날아왔을 때(동반인 기기 포함): 목록에서 지우고 안내 화면
export function handleIncomingDeletedTrip(syncId, data) {
  const incoming = data && typeof data === "object" ? data : {};
  const title = (incoming.meta && incoming.meta.title) || incoming.title || "";
  addTripTombstone(syncId, "deleted", title);
  removeTripFromMyTrips(syncId);
  try { localStorage.removeItem(STORAGE_KEY + "_" + syncId); } catch {}
  if (syncId === currentSyncId) state = { ...incoming, meta: incoming.meta || { title: title || "삭제된 여행" } };
  setSyncStatus("삭제된 여행", false);
  try { renderMyTrips(); } catch {}
  try { renderTripsModalList(); } catch {}
  checkTripGoneGate();
}

// 마지막으로 본/수정한 여행 순서로 남은 여행 하나를 고른다
export function nextTripAfterRemoval(removedId) {
  const list = getMyTrips().filter(t => t.syncId !== removedId);
  // 내가 호스트·동반인인 여행을 먼저, 남의 여행만 남았을 때만 그것으로
  const mine = list.filter(t => tripRoleOf(t.syncId) !== "guest");
  const pool = mine.length ? mine : list;
  pool.sort((a, b) => tripRecencyScore(b) - tripRecencyScore(a));
  return pool[0] || null;
}

export function stopCloudChannel() {
  if (sbChannel && sbClient) { try { sbClient.removeChannel(sbChannel); } catch {} }
  sbChannel = null;
}

export async function afterTripRemoved(removedId) {
  if (removedId !== currentSyncId) {
    renderMyTrips();
    renderTripsModalList();
    return;
  }
  stopCloudChannel();
  const next = nextTripAfterRemoval(removedId);
  if (next) {
    await switchTrip(next.syncId);
    document.querySelector('.nav-btn[data-tab="timeline"]')?.click();
    renderMyTrips();
    renderTripsModalList();
    return;
  }
  // 남은 여행이 없으면 새 여행 시작/프로필 화면으로 안전하게 이동
  goToFreshStart();
}

export function goToFreshStart() {
  isNewFlow = true;
  pendingNewTripSetup = false;
  stopCloudChannel();
  const u = new URL(location.href);
  u.searchParams.delete("trip");
  u.searchParams.delete("invite");
  u.searchParams.set("new", "1");
  history.replaceState(null, "", u.toString());
  document.getElementById("trip-gone-modal")?.classList.remove("open");
  document.getElementById("join-modal")?.classList.remove("open");
  closeTripsModal();
  if (!myProfile.nickname) { openProfileModal(true, "create"); return; }
  openTripTypeModal();
}

// 클라우드에서 여행 행 삭제 시도 → RLS/권한으로 막히면 data.deleted soft delete 폴백
export async function deleteTripFromCloud(syncId) {
  if (/^qa-/i.test(String(syncId || "")) || SAMPLE_TRIP_LIST.some(s => s.syncId === syncId)) {
    return { ok: true, mode: "local-only" };
  }
  if (!window.supabase) return { ok: false, error: "클라우드 모듈을 불러오지 못했어요" };
  let client = null;
  try {
    client = (sbClient && syncId === currentSyncId) ? sbClient : window.supabase.createClient(DEFAULT_SB.url, DEFAULT_SB.key);
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  let hardErr = "";
  try {
    // 호스트 확인 — 남의 여행은 지우지 않는다(기본 부산 여행 같은 실제 데이터 보호)
    const { data: row0, error: readErr0 } = await client.from("trip_dashboards").select("data").eq("sync_id", syncId).maybeSingle();
    const ownerId = row0 && row0.data && row0.data.meta ? row0.data.meta.hostId : "";
    if (ownerId && ownerId !== myProfile.id) {
      return { ok: false, mode: "forbidden", error: "이 여행의 호스트만 삭제할 수 있어요" };
    }
  } catch (e) { /* 확인 실패해도 아래 단계는 진행 */ }
  try {
    const { data, error } = await client.from("trip_dashboards").delete().eq("sync_id", syncId).select("sync_id");
    if (!error && Array.isArray(data) && data.length) return { ok: true, mode: "delete" };
    hardErr = error ? error.message : "삭제 권한이 없어 행이 지워지지 않았어요";
  } catch (e) { hardErr = String((e && e.message) || e); }
  try {
    const { data: row, error: readErr } = await client.from("trip_dashboards").select("data").eq("sync_id", syncId).maybeSingle();
    if (readErr) return { ok: false, error: readErr.message, hardError: hardErr };
    const nowIso = new Date().toISOString();
    const base = row && row.data && typeof row.data === "object" ? row.data : {};
    const next = { ...base, deleted: true, deletedAt: nowIso, deletedBy: myProfile.id };
    const { error: upErr } = await client.from("trip_dashboards").upsert({ sync_id: syncId, data: next, updated_at: nowIso });
    if (upErr) return { ok: false, error: upErr.message, hardError: hardErr };
    return { ok: true, mode: row ? "soft" : "soft-placeholder", hardError: hardErr };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}

// 동반인 나가기: 호스트 여행 데이터는 건드리지 않고 members·joinRequests에서 내 프로필만 뺀다
export async function removeMeFromCloudTrip(syncId) {
  if (/^qa-/i.test(String(syncId || "")) || SAMPLE_TRIP_LIST.some(s => s.syncId === syncId)) {
    return { ok: true, mode: "local-only" };
  }
  if (!window.supabase) return { ok: false, error: "클라우드 모듈을 불러오지 못했어요" };
  let client = null;
  try {
    client = (sbClient && syncId === currentSyncId) ? sbClient : window.supabase.createClient(DEFAULT_SB.url, DEFAULT_SB.key);
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  try {
    const { data, error } = await client.from("trip_dashboards").select("data").eq("sync_id", syncId).maybeSingle();
    if (error) return { ok: false, error: error.message };
    const cloud = data && data.data && typeof data.data === "object" ? data.data : null;
    if (!cloud) return { ok: true, mode: "no-cloud-row" };
    if (cloud.deleted === true) return { ok: true, mode: "already-deleted" };
    const inMembers = (cloud.members || []).some(m => m && m.id === myProfile.id);
    const inReqs = (cloud.joinRequests || []).some(r => r && r.id === myProfile.id);
    if (!inMembers && !inReqs) return { ok: true, mode: "noop" }; // 이미 빠져 있으면 굳이 쓰지 않는다
    const next = {
      ...cloud,
      members: (cloud.members || []).filter(m => m && m.id !== myProfile.id),
      joinRequests: (cloud.joinRequests || []).filter(r => r && r.id !== myProfile.id)
    };
    const nowIso = new Date().toISOString();
    const { error: upErr } = await client.from("trip_dashboards").update({ data: next, updated_at: nowIso }).eq("sync_id", syncId);
    if (upErr) return { ok: false, error: upErr.message };
    return { ok: true, mode: "patched" };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}

export async function deleteTrip(syncId) {
  if (tripRoleOf(syncId) !== "host") return leaveTrip(syncId);
  const t = getMyTrips().find(x => x.syncId === syncId) || {};
  const ok = await askDangerConfirm({
    title: "🗑️ 이 여행을 삭제할까요?",
    desc: "이 여행 계획을 완전히 삭제할까요? 동반인 화면에서도 더 이상 보이지 않아요.",
    detail: `🗑️ <b>지워짐</b> — “${escapeAttr(t.title || syncId)}”의 일정·경비·체크리스트, 내 기기 저장본, 클라우드 백업<br>👥 동반인 화면에서도 이 여행이 사라져요.`,
    confirmLabel: "🗑️ 삭제"
  });
  if (!ok) return;
  const res = await deleteTripFromCloud(syncId);
  if (res && res.mode === "forbidden") {
    return alert("이 여행의 호스트만 삭제할 수 있어요.\n동반인이라면 '🚪 나가기'로 내 목록에서 빼 주세요.");
  }
  addTripTombstone(syncId, "deleted", t.title || "");
  removeTripFromMyTrips(syncId);
  try { localStorage.removeItem(STORAGE_KEY + "_" + syncId); } catch {}
  if (syncId === DEFAULT_SB.syncId) { try { localStorage.removeItem(STORAGE_KEY); } catch {} }
  closeTripsModal();
  await afterTripRemoved(syncId);
  if (res && res.ok === false) {
    setTimeout(() => alert(`내 기기 목록에서는 삭제했어요.\n다만 클라우드 정리는 실패했어요 (${res.error || "연결 오류"}).`), 120);
  }
}

export async function leaveTrip(syncId) {
  if (tripRoleOf(syncId) === "host") return deleteTrip(syncId);
  const t = getMyTrips().find(x => x.syncId === syncId) || {};
  const ok = await askDangerConfirm({
    title: "🚪 이 여행에서 나갈까요?",
    desc: "이 여행에서 나가시겠어요? 호스트의 여행 계획은 유지되고 내 목록에서만 사라져요.",
    detail: `🛡️ <b>유지됨</b> — 호스트의 여행 계획·일정·경비는 그대로예요.<br>🗑️ <b>지워짐</b> — 내 목록의 “${escapeAttr(t.title || syncId)}”, 내 기기 저장본, 호스트 화면의 동반인 목록에 있는 내 이름.`,
    confirmLabel: "🚪 나가기"
  });
  if (!ok) return;
  const res = await removeMeFromCloudTrip(syncId);
  addTripTombstone(syncId, "left");
  removeTripFromMyTrips(syncId);
  try { localStorage.removeItem(STORAGE_KEY + "_" + syncId); } catch {}
  closeTripsModal();
  await afterTripRemoved(syncId);
  if (res && res.ok === false) {
    setTimeout(() => alert(`내 목록에서는 나갔어요.\n다만 호스트 쪽 동반인 목록 정리는 실패했어요 (${res.error || "연결 오류"}).`), 120);
  }
}
export function resetDefault() {
  if (!confirm("기본 부산 2박 3일 일정으로 되돌릴까요?")) return;
  state = structuredClone(DEFAULT_DATA);
  saveState();
}

export function renderTripsModalList() {
  const box = document.getElementById("trips-modal-list");
  if (!box) return;
  box.innerHTML = tripListHtml(getMyTrips());
}

export function openTripsModal() {
  document.getElementById("tm-rename-input").value = state.meta?.title || "";
  renderTripsModalList();
  document.getElementById("trip-gone-modal")?.classList.remove("open");
  document.body.classList.remove("trip-is-gone");
  document.getElementById("trips-modal").classList.add("open");
}
export function closeTripsModal() {
  document.getElementById("trips-modal").classList.remove("open");
  try { checkTripGoneGate(); } catch {}
}
export function renameCurrentTrip() {
  if (isTripUnavailable(currentSyncId)) return alert("삭제했거나 나간 여행은 이름을 바꿀 수 없어요.");
  const next = document.getElementById("tm-rename-input").value.trim();
  if (!next) return alert("여행 이름을 입력해 주세요.");
  state.meta.title = next;
  saveState();
  closeTripsModal();
}

export function copyNewUserStartUrl() {
  const u = new URL(location.href);
  u.search = "?new=1";
  navigator.clipboard?.writeText(u.toString());
  alert("처음 이용자용 새 여행 시작 링크(?new=1)를 복사했어요!");
}
export function closeWelcomeHostModal() { document.getElementById("welcome-host-modal")?.classList.remove("open"); }
export function enterAsNewHost() {
  closeWelcomeHostModal();
  openProfileModal(true, "create");
}
export function openNewTripSetupModal(forced = false) {
  const today = new Date();
  const d1 = toLocalIso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7));
  const d3 = toLocalIso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 9));
  document.getElementById("nts-title").value = "";
  document.getElementById("nts-dest").value = "";
  document.getElementById("nts-start").value = d1;
  document.getElementById("nts-end").value = d3;
  document.getElementById("nts-travelers").value = "2";
  document.getElementById("nts-close-btn").style.display = forced ? "none" : "inline-flex";
  prepareRouletteForSetup("domestic");
  document.getElementById("new-trip-setup-modal").classList.add("open");
}
export function closeNewTripSetupModal() {
  document.getElementById("new-trip-setup-modal").classList.remove("open");
  setTimeout(() => { try { updateAccessGate(); } catch {} }, 30);
}

export function buildDateRangeDays(startStr, endStr, dest) {
  const s = new Date(startStr + "T00:00:00"), e = new Date(endStr + "T00:00:00");
  const diff = Math.max(1, Math.min(14, Math.round((e - s) / 86400000) + 1));
  const wdays = ["일","월","화","수","목","금","토"];
  const days = [];
  for (let i = 0; i < diff; i++) {
    const d = new Date(s.getFullYear(), s.getMonth(), s.getDate() + i);
    const iso = toLocalIso(d);
    days.push({
      day: i + 1,
      date: iso,
      label: `${i + 1}일차 (${wdays[d.getDay()]})`,
      subtitle: `${dest || "여행"} ${i + 1}일차`,
      city: dest || "",
      cityLabel: dest || "",
      area: dest || "",
      planBTitle: "우천·날씨 변동 시 실내 코스",
      planBDesc: "카페·실내 전시·맛집 위주로 유동적으로 이동해 보세요.",
      items: []
    });
  }
  return days;
}

export async function createGuidedTrip() {
  const title = document.getElementById("nts-title").value.trim();
  const dest = document.getElementById("nts-dest").value.trim() || "국내 여행";
  const startDate = document.getElementById("nts-start").value;
  const endDate = document.getElementById("nts-end").value;
  const travelers = Math.max(1, Number(document.getElementById("nts-travelers").value) || 2);
  const outMode = document.getElementById("nts-out-mode")?.value || "기차";
  const inMode = document.getElementById("nts-in-mode")?.value || "기차";
  if (!title) return alert("여행 계획 이름을 입력해 주세요.");
  if (!startDate || !endDate || endDate < startDate) return alert("여행 날짜를 올바르게 선택해 주세요.");

  const newId = "trip-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 5);
  const newTrip = {
    meta: {
      title,
      destination: dest,
      startDate,
      endDate,
      travelers,
      hostId: myProfile.id,
      themeColor: "#c85a32",
      transportOut: outMode,
      transportIn: inMode,
      note: `${dest} 여행`
    },
    days: buildDateRangeDays(startDate, endDate, dest),
    expenses: [],
    weather: [],
    bookingAlerts: [],
    checklist: [
      { id: "c1", text: "숙소 및 교통편 예약 확인", done: false },
      { id: "c2", text: "보조배터리·충전기·신분증 챙기기", done: false }
    ],
    members: [],
    joinRequests: []
  };
  currentSyncId = newId;
  state = newTrip;
  currentDay = 1;
  resetRecommendState(); // 새 여행: 이전 여행의 추천 결과·미리보기 초기화
  // 가는 날·오는 날 교통수단에 맞춰 예매 오픈일 알림 자동 생성 (자차·기타 제외)
  const outAlert = addTransportBookingAlert(startDate, outMode, "가는 날");
  const inAlert = addTransportBookingAlert(endDate, inMode, "오는 날");
  localStorage.setItem(getLocalKey(), JSON.stringify(state));
  registerMyTrip(currentSyncId, state.meta);
  const u = new URL(location.href);
  u.searchParams.delete("new");
  u.searchParams.delete("invite");
  u.searchParams.set("trip", currentSyncId);
  history.replaceState(null, "", u.toString());
  closeNewTripSetupModal();
  renderAll();
  updateAccessGate();
  await startSupabase(DEFAULT_SB.url, DEFAULT_SB.key, currentSyncId);
  await pushToCloud(true);
  const al = [outAlert, inAlert].filter(Boolean);
  if (al.length) setTimeout(() => alert(`⏰ 가는 날·오는 날 교통수단 예매 오픈일 알림을 넣었어요.\n${al.map(r => `· ${r.displayTime} ${r.title}`).join("\n")}`), 150);
}