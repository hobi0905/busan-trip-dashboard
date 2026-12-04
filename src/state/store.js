// @module src/state/store.js
// 로컬 저장소 · 프로필 · 여행 상태 불러오기/저장 · 권한
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { DEFAULT_DATA, DEFAULT_SB, DELETED_TRIPS_KEY, MY_TRIPS_KEY, PROFILES_KEY, PROFILE_KEY, STORAGE_KEY, deletedKeyFor, tripsKeyFor } from "../config/constants.js";
import { AUSTRALIA_SAMPLE, getSampleTrip } from "../config/presets.js";
import { isInviteLink } from "./appState.js";
import { bookingExpenseList, expenseMatchesBooking } from "../domain/expenseSplitter.js";
import { isMoveCardItem, moveMinutesFromText } from "../ui/timeline.js";
import { isMemoItem } from "../ui/memo.js";
import { betweenDayItemExists, betweenPairActive, pruneBetweenRoutes } from "../ui/betweenRoutes.js";
import { isTripUnavailable, registerMyTrip } from "../ui/trips.js";
import { pushToCloud } from "./cloudSync.js";
import { ensureAirportOutfitAlert, syncDiningChecklist } from "../domain/openingHours.js";
import { getPacking, savePersonalPackingLocal } from "../domain/packing.js";
import { renderAll } from "../main.js";



/* =====================================================================
   이 기기에 저장된 프로필 여러 개(멀티 프로필) 관리
   ===================================================================== */
export function getSavedProfiles() {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(p => p && p.id && p.nickname) : [];
  } catch { return []; }
}

export function addSavedProfile(prof) {
  if (!prof || !prof.id || !prof.nickname) return;
  const list = getSavedProfiles().filter(p => p.id !== prof.id);
  list.unshift({ id: prof.id, nickname: prof.nickname, avatar: prof.avatar || "", passHash: prof.passHash || "", bio: prof.bio || "", likes: Array.isArray(prof.likes) ? prof.likes.slice() : [], at: new Date().toISOString() });
  try { localStorage.setItem(PROFILES_KEY, JSON.stringify(list)); } catch {}
}

export function removeSavedProfile(profileId) {
  try { localStorage.setItem(PROFILES_KEY, JSON.stringify(getSavedProfiles().filter(p => p.id !== profileId))); } catch {}
}

// 예전 버전(프로필 1개) 저장소를 그대로 이어받는다 — 지금 쓰는 프로필에게만 복사
export function migrateLegacyProfileData() {
  if (localStorage.getItem("busan_trip_profiles_migrated_v1") === "1") return;
  const pid = myProfile && myProfile.id;
  if (!pid) return;
  const tKey = tripsKeyFor(pid);
  if (!localStorage.getItem(tKey)) {
    const legacy = localStorage.getItem(MY_TRIPS_KEY);
    if (legacy) localStorage.setItem(tKey, legacy);
  }
  const dKey = deletedKeyFor(pid);
  if (!localStorage.getItem(dKey)) {
    const legacyD = localStorage.getItem(DELETED_TRIPS_KEY);
    if (legacyD) localStorage.setItem(dKey, legacyD);
  }
  if (myProfile.nickname) addSavedProfile(myProfile);
  localStorage.setItem("busan_trip_profiles_migrated_v1", "1");
}

export function loadMyProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const fresh = { id: "u_" + Math.random().toString(36).slice(2, 10), nickname: "", avatar: "" };
  localStorage.setItem(PROFILE_KEY, JSON.stringify(fresh));
  return fresh;
}

export function isHost() {
  if (!state.meta) return true;
  if (!state.meta.hostId && !isInviteLink) {
    state.meta.hostId = myProfile.id;
  }
  return state.meta.hostId === myProfile.id;
}

export function getMyRole() {
  if (isHost()) return "host";
  const m = (state.members || []).find(x => x.id === myProfile.id);
  if (m) return m.role || "viewer";
  if (isInviteLink) return "guest";
  return "editor";
}

export function canEdit() {
  const r = getMyRole();
  return r === "host" || r === "editor";
}

export function getLocalKey() { return STORAGE_KEY + "_" + currentSyncId; }

// 시드·템플릿 일정 id — 이 id 들은 처음부터 의도된 이동 시간을 갖고 있으므로 정리 대상이 아니다
export var seedItemIdCache = null;
export function seedItemIds() {
  if (seedItemIdCache) return seedItemIdCache;
  const ids = new Set();
  const add = (trip) => ((trip && trip.days) || []).forEach(day => (day.items || []).forEach(it => {
    if (it && it.id != null) ids.add(String(it.id));
  }));
  add(DEFAULT_DATA);
  add(AUSTRALIA_SAMPLE);
  seedItemIdCache = ids;
  return ids;
}

/* 🧹 일반 장소에 예전 코드가 넣던 더미 이동값 정리
   · 새 일정 추가가 늘 moveMin: 10 을 넣어서 일반 장소 카드에 '🚶 (10분 · ₩0)' 이 뜨고
     상단 '총 이동'에도 10분씩 더해졌다. 그 흔적(moveMin 10 · moveCost 0)만 지운다.
   · 이동 카드(fromPlace/toPlace·화살표)나 실제 이동 시간을 적은 이동수단('도보 10분' 등),
     시드·템플릿 일정의 의도된 값은 그대로 둔다. */
export function stripDummyMoveDefaults(d) {
  if (!d || !Array.isArray(d.days)) return d;
  const seeds = seedItemIds();
  d.days.forEach(day => (day.items || []).forEach(it => {
    if (!it || isMemoItem(it)) return;
    if (it.id != null && seeds.has(String(it.id))) return;
    if (isMoveCardItem(it)) {
      // 이동 카드: 옛 코드가 박아 둔 moveMin 10 보다 카드에 적힌 실제 시간이 우선이다
      // (예: moveMode '수인분당선 → 5호선 · 약 75분' + moveMin 10 → 75분)
      if ((Number(it.moveMin) || 0) === 10) {
        const real = moveMinutesFromText(it.moveMode) || moveMinutesFromText(it.stay);
        if (real > 0 && real !== 10) it.moveMin = real;
      }
      return;
    }
    if ((Number(it.moveCost) || 0) > 0) return;
    if ((Number(it.moveMin) || 0) !== 10) return;
    const mode = String(it.moveMode || "").trim();
    if (mode && !/^도보$/.test(mode)) return;   // '도보 10분'처럼 시간을 적었거나 다른 수단이면 실제 값
    it.moveMode = "";
    it.moveMin = 0;
    it.moveCost = 0;
  }));
  return d;
}

export function hydrateDefaults(d) {
  if (!d || !Array.isArray(d.days)) return d;
  try { stripDummyMoveDefaults(d); } catch (e) { console.warn("dummy move clean", e); }
  d.days.forEach(day => {
    const defDay = DEFAULT_DATA.days.find(x => x.day === day.day);
    if (!defDay) return;
    (day.items || []).forEach(it => {
      const defIt = defDay.items.find(x => x.id === it.id);
      if (!defIt) return;
      if (typeof it.lat !== "number" && typeof defIt.lat === "number") { it.lat = defIt.lat; it.lng = defIt.lng; }
      if (!Array.isArray(it.menus) && Array.isArray(defIt.menus)) { it.menus = structuredClone(defIt.menus); }
    });
  });
  return d;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(getLocalKey()) || (currentSyncId === DEFAULT_SB.syncId ? localStorage.getItem(STORAGE_KEY) : null);
    if (raw) return hydrateDefaults(JSON.parse(raw));
    const sample = getSampleTrip(currentSyncId);
    return sample || structuredClone(DEFAULT_DATA);
  } catch {
    const sample = getSampleTrip(currentSyncId);
    return sample || structuredClone(DEFAULT_DATA);
  }
}

export function saveState(skipCloud = false) {
  // 삭제했거나 나간 여행은 로컬·클라우드 어디에도 다시 쓰지 않는다(되살아남 방지)
  if (isTripUnavailable(currentSyncId)) return;
  try { syncDiningChecklist(); ensureAirportOutfitAlert(); } catch (e) { console.warn("checklist sync error", e); }
  try { savePersonalPackingLocal(getPacking()); } catch (e) {}
  try { pruneBetweenRoutes(); } catch (e) { console.warn("between route prune", e); }   // 지운 일정의 구간 기록 정리
  localStorage.setItem(getLocalKey(), JSON.stringify(state));
  try { registerMyTrip(currentSyncId, state.meta, true); } catch (e) {}
  renderAll();
  if (!skipCloud && sbClient) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => pushToCloud(true), 450);
  }
}

export function inferItemExpenseCategory(it) {
  const text = `${it.place || ""} ${(it.badges || []).join(" ")} ${it.moveMode || ""}`;
  // '출발 → 도착' 이동 카드는 목적지가 호텔·숙소여도 교통비로 잡는다 (숙소 요금과 섞이지 않게)
  if (it.fromPlace || it.toPlace) {
    if (/해변열차|스카이캡슐|케이블카|유람선/.test(it.place || "")) return "관광";
    if (/물품보관함/.test(it.place || "")) return "기타";
    return "교통";
  }
  if (/호텔|숙소|펜션|리조트|체크인|에어비앤비|모텔|게스트하우스/.test(text)) return "숙소";
  if (/택시|KTX|SRT|버스|전철|지하철|열차|비행기|항공|시외버스|공항|대중교통/.test(it.place || "") || (it.badges || []).some(b => /택시|KTX|항공|버스|전철|대중교통/.test(b))) {
    if (/해변열차|스카이캡슐|케이블카|유람선/.test(it.place || "")) return "관광";
    if (/물품보관함/.test(it.place || "")) return "기타";
    return "교통";
  }
  if (Array.isArray(it.menus) || /국밥|피자|떡볶이|카페|커피|식당|음식점|바|술집|맛집|브런치|레스토랑/.test(text)) return "식비";
  if (/전망대|해수욕장|박물관|미술관|투어|관광|체험|테마파크/.test(text)) return "관광";
  return "기타";
}

// 💳 대중교통 요금 — 교통카드에 충전해 두고 타면 따로 결제할 게 없으니 기본은 경비 합계에서 뺀다
//   (버스·지하철 같은 시내 대중교통. KTX·SRT·항공·렌터카·택시·예약 결제는 그대로 포함)
export function isPublicTransitFareItem(it, amount) {
  if (!it) return false;
  const moveCost = Number(it.moveCost) || 0;
  const total = Number(amount != null ? amount : it.costTotal) || 0;
  // 이동 카드의 요금 자체일 때만 (숙소·식비가 섞인 카드는 건드리지 않는다)
  if (!(moveCost > 0 && Math.abs(moveCost - total) <= 1)) return false;
  const text = `${it.place || ""} ${it.moveMode || ""} ${(it.badges || []).join(" ")}`;
  if (/KTX|SRT|ITX|새마을|무궁화|기차|열차|항공|비행|렌터카|렌트|택시|크루즈|유람선|페리|예매|예약 완료/.test(text)) return false;
  if (/공항철도|공항버스|리무진/.test(text)) return true;
  if (/공항/.test(text)) return false;
  return /버스|지하철|전철|환승|대중교통|호선|급행|간선|지선|광역|시내버스|마을버스|트램|노면전차/.test(text);
}

// 경비 탭에서 사용자가 직접 켜고 끈 값이 있으면 그걸 따르고, 없으면 기본값
export function expenseIncluded(id, defIncluded) {
  const map = (state && state.expenseIncludeMap) || {};
  if (Object.prototype.hasOwnProperty.call(map, id)) return Boolean(map[id]);
  return Boolean(defIncluded);
}

export function getSyncedExpenses() {
  const statusMap = state.expenseStatusMap || {};
  const list = [];
  let transitBusSum = 0;
  const bookings = Array.isArray(state.bookings) ? state.bookings : [];

  (state.days || []).forEach(day => {
    (day.items || []).forEach(it => {
      if (isMemoItem(it)) return;   // 📝 메모는 지출 항목을 만들지 않는다
      const ct = Number(it.costTotal) || 0;
      const mc = Number(it.moveCost) || 0;
      const cat = inferItemExpenseCategory(it);

      if (ct > 0) {
        // 같은 지출이 🏨🚆 예약 내역에 등록돼 있으면 예약 쪽을 대표로 쓰고 여기는 건너뛴다(중복 합산 방지)
        if (expenseMatchesBooking(it, cat, ct, bookings)) return;
        const eid = "tl_" + it.id;
        const defStatus = /예약 완료/.test((it.badges || []).join(" ")) ? "완료" : (/예약|예매|오픈|숙소/.test(cat + " " + (it.badges || []).join(" ")) ? "예정" : "현장");
        const transitFare = isPublicTransitFareItem(it, ct);
        list.push({
          id: eid,
          timelineItemId: it.id,
          dayNum: day.day,
          category: cat,
          name: `${day.day}일차 · ${it.place}`,
          amount: ct,
          status: statusMap[eid] || defStatus,
          fromTimeline: true,
          transit: transitFare,
          included: expenseIncluded(eid, !transitFare)
        });
      }
      if (mc > 0 && mc !== ct) {
        transitBusSum += mc;
      }
    });
  });

  if (transitBusSum > 0) {
    const eid = "tl_transit_local";
    list.push({
      id: eid,
      category: "교통",
      name: "일정 내 대중교통 이동 합계 (버스·지하철)",
      amount: transitBusSum,
      status: statusMap[eid] || "현장",
      fromTimeline: true,
      transit: true,
      included: expenseIncluded(eid, false)
    });
  }

  // 🧭 일정 사이 구간 길찾기로 고른 대중교통 요금 — 1인 요금 × 인원수, 대중교통이라 기본은 제외
  const brTravelers = Math.max(1, Number(state.meta && state.meta.travelers) || 2);
  (state.days || []).forEach(day => {
    const store = day && day.betweenRoutes;
    if (!store || typeof store !== "object") return;
    Object.keys(store).forEach(pairKey => {
      const rec = store[pairKey];
      const per = Number(rec && rec.farePer) || 0;
      if (!(per > 0)) return;
      const cut = pairKey.indexOf("__");
      const fromId = cut >= 0 ? pairKey.slice(0, cut) : "";
      const toId = cut >= 0 ? pairKey.slice(cut + 2) : "";
      // 사라진 일정의 구간은 세지 않는다 — 🏨🚆 예약 자동 카드(bkvl-…)도 구간의 끝이 된다
      if (!betweenDayItemExists(day, fromId) || !betweenDayItemExists(day, toId)) return;
      if (!betweenPairActive(day, fromId, toId)) return;  // 순서가 바뀌어 더 이상 이어지지 않는 구간도 세지 않는다
      const eid = "tl_br_" + day.day + "_" + pairKey;
      const fromName = (rec.from && rec.from.name) || "출발";
      const toName = (rec.to && rec.to.name) || "도착";
      list.push({
        id: eid,
        dayNum: day.day,
        category: "교통",
        name: `${day.day}일차 · ${fromName} → ${toName} 구간 이동`,
        amount: per * brTravelers,
        status: statusMap[eid] || "현장",
        fromTimeline: true,
        transit: true,
        included: expenseIncluded(eid, false)
      });
    });
  });

  // 🏨 숙소 · 🚆 교통편 예약 내역 → 경비 목록(금액·결제 상태 그대로 반영)
  bookingExpenseList().forEach(e => {
    list.push({ ...e, status: statusMap[e.id] || e.status });
  });

  (state.expenses || []).forEach(e => {
    if (e.manual || !/^e[1-9]$/.test(e.id)) {
      list.push(e);
    }
  });
  // 예약·직접 추가한 경비는 그대로 포함 — 필드가 없는 항목은 포함으로 본다
  list.forEach(e => {
    if (typeof e.included !== "boolean") e.included = true;
    if (typeof e.transit !== "boolean") e.transit = false;
  });
  return list;
}