// @module src/state/cloudSync.js
// Supabase 클라우드 동기화 · 여행 복원/백업
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { DEFAULT_SB, STORAGE_KEY } from "../config/constants.js";
import { getSupabaseClient } from "../services/auth.js";
import { getLocalKey, hydrateDefaults, loadState, saveState, stripDummyMoveDefaults } from "./store.js";
import { autoRefreshWeather } from "../ui/weather.js";
import { checkLockScreen, getShareUrl } from "../ui/profile.js";
import { getTripTombstone, handleIncomingDeletedTrip, isTripUnavailable, markTripOpened, maybeOpenMyTripAtBoot } from "../ui/trips.js";
import { resetRecommendState } from "../ui/recommend.js";
import { renderAll } from "../main.js";



// 삭제·나간 여행을 링크로 열었을 때 안내 화면
export function checkTripGoneGate() {
  const modal = document.getElementById("trip-gone-modal");
  if (!modal) return;
  const newTripFlowOpen = ["trip-type-modal", "new-trip-setup-modal", "overseas-setup-modal", "profile-modal", "welcome-host-modal", "entry-chooser-modal", "trips-modal", "members-modal", "share-modal", "danger-confirm-modal"]
    .some(id => document.getElementById(id)?.classList.contains("open"));
  if (newTripFlowOpen) { modal.classList.remove("open"); document.body.classList.remove("trip-is-gone"); return; }
  const tt = getTripTombstone(currentSyncId);
  const deletedByData = Boolean(state && (state.deleted === true || state.meta?.deleted === true));
  if (!tt && !deletedByData) { modal.classList.remove("open"); document.body.classList.remove("trip-is-gone"); return; }
  const left = Boolean(tt && tt.kind === "left");
  document.getElementById("trip-gone-title").textContent = left ? "🚪 나간 여행입니다" : "🗑️ 삭제된 여행입니다";
  document.getElementById("trip-gone-desc").innerHTML = left
    ? "이 여행에서 나갔어요.<br>호스트의 여행 계획은 그대로 유지되고, 내 목록에서만 사라져요."
    : "이 여행 계획은 삭제됐어요.<br>링크로 다시 들어와도 열리지 않고, 동반인 화면에서도 더 이상 보이지 않아요.";
  document.body.classList.add("trip-is-gone");
  modal.classList.add("open");
}

export async function switchTrip(syncId) {
  document.getElementById("trips-modal")?.classList.remove("open");
  currentSyncId = syncId;
  state = loadState();
  resetRecommendState(); // 이전 여행의 추천 결과·미리보기·입력값이 따라오지 않게
  markTripOpened(syncId);
  history.replaceState(null, "", getShareUrl());
  renderAll();
  checkLockScreen();
  checkTripGoneGate();
  await startSupabase(DEFAULT_SB.url, DEFAULT_SB.key, currentSyncId);
  autoRefreshWeather();
}

/* Supabase Cloud Sync */
export function initSupabaseFromStorage() {
  startSupabase(DEFAULT_SB.url, DEFAULT_SB.key, currentSyncId);
}

export async function startSupabase(url, key, syncId) {
  // QA 검증용 트립(qa-… )은 실제 클라우드 백업을 건드리지 않는다
  if (/^qa-/i.test(String(syncId || ""))) {
    sbClient = null;
    return setSyncStatus("QA 테스트 트립 · 클라우드 동기화 꺼짐", false);
  }
  if (!window.supabase) return setSyncStatus("마지막 백업: 연결 실패", false);
  // 로그인 세션이 하나로 유지되도록 앱 전체가 같은 Supabase 클라이언트를 쓴다
  sbClient = getSupabaseClient(url, key) || window.supabase.createClient(url, key);
  await pullFromCloud(true, syncId);
  // 첫 진입이 남의 여행(기본 부산 여행 등)에 떨어졌으면 내 여행으로 데려간다
  try { await maybeOpenMyTripAtBoot(syncId); } catch (e) { console.warn("entry trip", e); }
  // 그 사이 다른 여행으로 넘어갔으면 그 여행의 startSupabase 가 실시간 채널을 맡는다
  if (syncId !== currentSyncId) return;

  if (sbChannel) sbClient.removeChannel(sbChannel);
  sbChannel = sbClient
    .channel("trip_" + syncId)
    .on("postgres_changes", { event: "*", schema: "public", table: "trip_dashboards", filter: `sync_id=eq.${syncId}` }, (payload) => {
      if (syncId !== currentSyncId) return; // 이미 다른 여행으로 넘어갔으면 무시
      if (payload.new && payload.new.data) {
        if (payload.new.data.deleted === true) {
          handleIncomingDeletedTrip(syncId, payload.new.data);
          return;
        }
        state = stripDummyMoveDefaults(payload.new.data);
        localStorage.setItem(getLocalKey(), JSON.stringify(state));
        renderAll();
        checkLockScreen();
        setSyncStatus(`마지막 백업: ${formatBackupTime(payload.new.updated_at)}`, true);
      }
    })
    .subscribe();
}

export function formatBackupTime(iso) {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

// 이 여행의 로컬 저장본이 이 기기에 있는가(없으면 아직 클라우드에서 받아 오기 전)
export function hasLocalTripCopy(syncId) {
  try { return Boolean(localStorage.getItem(STORAGE_KEY + "_" + syncId)); } catch { return false; }
}

/* ☁️ 클라우드에서 여행 받아오기
   - 응답을 기다리는 사이 다른 여행으로 넘어갔으면 그 응답은 버린다.
     (예전에는 늦게 도착한 이전 여행 응답이 지금 여행의 화면·로컬 저장본을 덮어써서,
      새로고침을 해야 제대로 뜨는 증상이 생겼다) */
export async function pullFromCloud(silent = false, syncId = currentSyncId) {
  if (!sbClient) return;
  const targetId = syncId;
  const { data, error } = await sbClient.from("trip_dashboards").select("data, updated_at").eq("sync_id", targetId).maybeSingle();
  if (targetId !== currentSyncId) return;   // 이미 다른 여행으로 넘어감 — 늦은 응답 무시
  if (error) return setSyncStatus("백업 불러오기 오류: " + error.message, false);
  if (data && data.data) {
    if (data.data.deleted === true) {
      // 호스트가 삭제한 여행: 내용은 그리지 않고 안내 화면만 보여 준다
      handleIncomingDeletedTrip(targetId, data.data);
      return;
    }
    state = hydrateDefaults(data.data);
    localStorage.setItem(STORAGE_KEY + "_" + targetId, JSON.stringify(state));
    renderAll();
    checkLockScreen();
    setSyncStatus(`마지막 백업: ${formatBackupTime(data.updated_at)}`, true);
    if (!silent) alert("클라우드 백업을 불러왔습니다!");
  } else if (targetId === DEFAULT_SB.syncId || hasLocalTripCopy(targetId)) {
    // 클라우드에 행이 없다 = 이 기기에서 처음 만든 여행일 때만 올린다.
    // (링크로 처음 들어온 여행을 코드 기본 일정으로 덮어쓰지 않게)
    await pushToCloud(true);
  }
}

export async function pushToCloud(silent = false) {
  if (!sbClient) return;
  if (isTripUnavailable(currentSyncId)) return; // 삭제·나간 여행은 클라우드에 다시 쓰지 않는다
  const nowIso = new Date().toISOString();
  const { error } = await sbClient.from("trip_dashboards").upsert({
    sync_id: currentSyncId,
    data: state,
    updated_at: nowIso
  });
  if (error) setSyncStatus("백업 저장 오류: " + error.message, false);
  else {
    setSyncStatus(`마지막 백업: ${formatBackupTime(nowIso)}`, true);
    if (!silent) alert("클라우드에 백업했습니다!");
  }
}

export function setSyncStatus(msg, ok) {
  const pill = document.getElementById("hdr-sync");
  pill.textContent = ok ? "☁️ 자동 동기화" : "로컬 저장됨";
  pill.className = "pill " + (ok ? "sync-ok" : "sync-local");
  document.getElementById("sb-status").textContent = msg;
  const lbl = document.getElementById("sync-trip-label");
  if (lbl) lbl.textContent = `현재 여행: ${state.meta.title}`;
}

export function exportJson() {
  const txt = JSON.stringify(state, null, 2);
  document.getElementById("json-box").value = txt;
  navigator.clipboard?.writeText(txt);
  alert("현재 여행 JSON이 입력창과 클립보드에 복사되었습니다!");
}
export function importJson() {
  try {
    const parsed = JSON.parse(document.getElementById("json-box").value);
    if (!parsed.meta || !parsed.days || !parsed.expenses) throw new Error("형식 오류");
    state = parsed;
    saveState();
    alert("새 여행 일정 JSON을 적용했습니다!");
  } catch (e) {
    alert("유효한 여행 JSON 형식이 아닙니다.");
  }
}