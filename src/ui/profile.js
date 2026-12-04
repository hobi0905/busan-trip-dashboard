// @module src/ui/profile.js
// 프로필 전환/로그인 · 내 정보 · 멤버 관리 · 입장 게이트
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.

import { DEFAULT_SB, LIKE_OPTIONS, PROFILE_KEY, STORAGE_KEY, deletedKeyFor, tripsKeyFor } from "../config/constants.js";
import { isInviteLink, urlTripParam } from "../state/appState.js";
import { addSavedProfile, getSavedProfiles, isHost, loadMyProfile, removeSavedProfile, saveState } from "../state/store.js";
import { escapeAttr } from "../utils/format.js";
import { renderHeader } from "./header.js";
import { updateDayFloatBar } from "./timeline.js";
import { askDangerConfirm } from "./modals.js";
import { renderHome } from "./home.js";
import { sha256 } from "../utils/crypto.js";
import { addTripTombstone, deleteTripFromCloud, getMyTrips, getStoredTrips, goToFreshStart, isTripTombstoned, isTripUnavailable, loadMyTripPool, openMostRecentTrip, openTripTypeModal, openTripsModal, removeMeFromCloudTrip, removeTripFromMyTrips, renderMyTrips, renderTripsModalList, stopCloudChannel, tripRecencyScore, tripRoleOf } from "./trips.js";
import { checkTripGoneGate, pullFromCloud, switchTrip } from "../state/cloudSync.js";
import { mountProfileSheet } from "./tabs.js";
import { renderAll } from "../main.js";



/* Profile, Invite & Member Approval */
export let profileModalMode = "create";

export function setProfileMode(mode) {
  profileModalMode = mode;
  const isCreate = mode === "create";
  document.getElementById("prof-tab-create").className = `btn btn-sm ${isCreate ? "btn-primary" : "btn-soft"}`;
  document.getElementById("prof-tab-login").className = `btn btn-sm ${!isCreate ? "btn-primary" : "btn-soft"}`;
  document.getElementById("prof-avatar-row").style.display = isCreate ? "flex" : "none";
  document.getElementById("prof-password").placeholder = isCreate
    ? "비밀번호 설정 (다른 기기·링크에서 불러올 때 필요)"
    : "설정했던 비밀번호 입력";
  document.getElementById("prof-submit-btn").textContent = isCreate
    ? (myProfile.nickname && !profileCreateFresh ? "프로필 저장하기" : "프로필 만들고 시작하기")
    : "내 프로필 불러오기";
  const msg = document.getElementById("prof-msg");
  if (msg) { msg.style.display = "none"; msg.textContent = ""; }
  // 로그인된 프로필이 있을 때만 로그아웃·탈퇴 버튼
  const loggedIn = Boolean(myProfile && myProfile.nickname);
  const delBtn = document.getElementById("prof-delete-btn");
  const delNote = document.getElementById("prof-delete-note");
  const outBtn = document.getElementById("prof-logout-btn");
  const outNote = document.getElementById("prof-logout-note");
  if (delBtn) delBtn.style.display = loggedIn ? "inline-flex" : "none";
  if (delNote) delNote.style.display = loggedIn ? "block" : "none";
  if (outBtn) outBtn.style.display = loggedIn ? "inline-flex" : "none";
  if (outNote) outNote.style.display = loggedIn ? "block" : "none";
}

export function likeLabel(key) {
  const o = LIKE_OPTIONS.find(x => x.key === key);
  return o ? o.label : key;
}

export function renderLikesBox() {
  const box = document.getElementById("prof-likes-box");
  if (!box) return;
  const mine = Array.isArray(myProfile.likes) ? myProfile.likes : [];
  box.innerHTML = LIKE_OPTIONS.map(o =>
    `<span class="chip ${mine.includes(o.key) ? "selected" : ""}" onclick="toggleMyLike('${o.key}')">${mine.includes(o.key) ? "✓ " : ""}${o.label}</span>`
  ).join("");
}

export function toggleMyLike(key) {
  const likes = Array.isArray(myProfile.likes) ? myProfile.likes.slice() : [];
  const i = likes.indexOf(key);
  if (i >= 0) likes.splice(i, 1); else likes.push(key);
  myProfile.likes = likes;
  renderLikesBox(); // 소개글 입력 중인 값은 건드리지 않는다
}

export function renderMyPageBox() {
  const nameEl = document.getElementById("prof-me-name");
  if (!nameEl) return;
  const av = document.getElementById("prof-me-avatar");
  if (av) av.innerHTML = myProfile.avatar
    ? `<img src="${escapeAttr(myProfile.avatar)}" style="width:100%;height:100%;object-fit:cover;" />`
    : (myProfile.nickname ? escapeAttr(myProfile.nickname.slice(0, 1)) : "👤");
  nameEl.textContent = myProfile.nickname || "프로필 없음";
  const sub = document.getElementById("prof-me-sub");
  if (sub) sub.textContent = myProfile.nickname
    ? "이 소개와 취향은 동반인에게도 보여요."
    : "닉네임과 사진을 정하면 여행마다 표시돼요.";
  const bio = document.getElementById("prof-bio");
  if (bio) bio.value = myProfile.bio || "";
  const pwBox = document.getElementById("prof-pw-box");
  if (pwBox) pwBox.style.display = myProfile.nickname ? "block" : "none";
  renderLikesBox();
}

/* 🔐 내 비밀번호 변경 — 로컬(passHash)과 클라우드 __profile__:<닉네임>을 함께 갱신 */
export async function changeMyPassword() {
  const msgEl = document.getElementById("prof-pw-msg");
  const say = (text, ok) => {
    if (!msgEl) return;
    msgEl.style.display = "block";
    msgEl.textContent = text;
    msgEl.style.color = ok ? "var(--success)" : "var(--danger)";
  };
  if (!myProfile || !myProfile.nickname) return say("먼저 프로필을 만들어 주세요.");
  const cur = document.getElementById("prof-pw-cur")?.value || "";
  const nw = document.getElementById("prof-pw-new")?.value || "";
  const nw2 = document.getElementById("prof-pw-new2")?.value || "";
  if (!cur) return say("현재 비밀번호를 입력해 주세요.");
  if (!nw) return say("새 비밀번호를 입력해 주세요.");
  if (/\s/.test(nw)) return say("비밀번호에는 공백을 쓸 수 없어요.");
  if (nw.length < 4) return say("새 비밀번호는 4자 이상으로 정해 주세요.");
  if (nw !== nw2) return say("새 비밀번호가 서로 달라요. 다시 확인해 주세요.");
  if (nw === cur) return say("지금 쓰는 비밀번호와 다른 걸로 정해 주세요.");

  const btn = document.getElementById("prof-pw-btn");
  if (btn) { btn.disabled = true; btn.textContent = "확인 중..."; }
  try {
    const curHash = await sha256(cur);
    const localHash = myProfile.passHash || "";
    let cloudRow = null;
    try { cloudRow = await fetchCloudProfileRow(myProfile.nickname); } catch { cloudRow = null; }
    const cloudHash = cloudRow && cloudRow.passHash ? cloudRow.passHash : "";
    if (!localHash && !cloudHash) return say("이 프로필에는 비밀번호가 없어요. 새 프로필로 다시 만들어 주세요.");
    if (localHash !== curHash && cloudHash !== curHash) return say("현재 비밀번호가 일치하지 않아요.");

    const newHash = await sha256(nw);
    myProfile.passHash = newHash;
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(myProfile)); } catch {}
    addSavedProfile(myProfile);

    let cloudNote = "";
    try {
      const client = ensureSbClient();
      if (!client) {
        cloudNote = " (오프라인 — 이 기기에만 저장했어요)";
      } else {
        const nickKey = "__profile__:" + String(myProfile.nickname || "").toLowerCase();
        const { data: existing } = await client.from("trip_dashboards").select("data").eq("sync_id", nickKey).maybeSingle();
        const base = existing && existing.data && typeof existing.data === "object" ? existing.data : {};
        const doc = {
          ...base,
          id: myProfile.id || base.id,
          nickname: myProfile.nickname,
          avatar: myProfile.avatar || base.avatar || "",
          passHash: newHash,
          bio: myProfile.bio || base.bio || "",
          likes: Array.isArray(myProfile.likes) ? myProfile.likes.slice() : (Array.isArray(base.likes) ? base.likes : []),
          deleted: false,
          updatedAt: new Date().toISOString()
        };
        delete doc.deletedAt;
        const { error } = await client.from("trip_dashboards").upsert(
          { sync_id: nickKey, data: doc, updated_at: new Date().toISOString() },
          { onConflict: "sync_id" }
        );
        if (error) cloudNote = ` (클라우드 저장은 실패: ${error.message})`;
      }
    } catch { cloudNote = " (클라우드 저장 실패 — 이 기기에는 저장했어요)"; }

    ["prof-pw-cur", "prof-pw-new", "prof-pw-new2"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    renderSavedProfilesBox();
    say(`✅ 비밀번호가 변경되었어요!${cloudNote}`, true);
    alert(`✅ 비밀번호가 변경되었어요!${cloudNote}`);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "🔐 비밀번호 변경"; }
  }
}

export async function saveMyPageInfo() {
  if (!myProfile || !myProfile.nickname) return alert("먼저 닉네임을 정해 주세요.");
  const bio = (document.getElementById("prof-bio")?.value || "").slice(0, 200);
  myProfile.bio = bio;
  myProfile.likes = Array.isArray(myProfile.likes) ? myProfile.likes : [];
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(myProfile)); } catch {}
  addSavedProfile(myProfile);
  // 이 여행의 동반인 정보에도 내 소개·취향을 남긴다
  const meInMembers = (state.members || []).find(m => m.id === myProfile.id);
  if (meInMembers) { meInMembers.nickname = myProfile.nickname; meInMembers.avatar = myProfile.avatar || ""; meInMembers.bio = bio; meInMembers.likes = myProfile.likes.slice(); }
  if (isHost() && state.meta) {
    state.meta.hostProfile = { nickname: myProfile.nickname, avatar: myProfile.avatar || "", bio, likes: myProfile.likes.slice() };
  }
  // 클라우드 프로필에도 저장
  let cloudNote = "";
  try {
    const client = ensureSbClient();
    if (client) {
      const nickKey = "__profile__:" + String(myProfile.nickname || "").toLowerCase();
      const { data: existing } = await client.from("trip_dashboards").select("data").eq("sync_id", nickKey).maybeSingle();
      const base = existing && existing.data && typeof existing.data === "object" ? existing.data : {};
      const doc = {
        ...base,
        id: myProfile.id, nickname: myProfile.nickname,
        avatar: myProfile.avatar || base.avatar || "",
        passHash: myProfile.passHash || base.passHash || "",
        bio, likes: myProfile.likes.slice(),
        deleted: false,
        updatedAt: new Date().toISOString()
      };
      delete doc.deletedAt;
      const { error } = await client.from("trip_dashboards").upsert({ sync_id: nickKey, data: doc, updated_at: new Date().toISOString() }, { onConflict: "sync_id" });
      if (error) cloudNote = ` (클라우드 저장은 실패: ${error.message})`;
    }
  } catch (e) { cloudNote = " (클라우드 저장 실패)"; }
  if (!isTripUnavailable(currentSyncId)) saveState(); else renderMyPageBox();
  renderSavedProfilesBox();
  renderMembersModal();
  alert(`프로필 소개·취향을 저장했어요.${cloudNote}`);
}

export async function fetchCloudProfileRow(nickname) {
  const nick = String(nickname || "").trim().toLowerCase();
  if (!nick || !window.supabase) return null;
  try {
    const client = ensureSbClient() || window.supabase.createClient(DEFAULT_SB.url, DEFAULT_SB.key);
    if (!client) return null;
    const { data } = await client.from("trip_dashboards").select("data").eq("sync_id", "__profile__:" + nick).maybeSingle();
    const d = data && data.data;
    if (!d || d.deleted === true) return null;
    return d;
  } catch { return null; }
}

export function closeUserProfileCard() {
  document.getElementById("user-profile-modal")?.classList.remove("open");
}

export async function openUserProfileCard(person) {
  const p = person || {};
  const isMe = Boolean(myProfile && p.id && p.id === myProfile.id);
  const avatarEl = document.getElementById("upc-avatar");
  const nameEl = document.getElementById("upc-name");
  const roleEl = document.getElementById("upc-role");
  const bioEl = document.getElementById("upc-bio");
  const likesEl = document.getElementById("upc-likes");
  const noteEl = document.getElementById("upc-note");
  if (!avatarEl) return;
  const nickname = p.nickname || (isMe ? myProfile.nickname : "") || "이름 없음";
  const avatar = p.avatar || (isMe ? myProfile.avatar : "") || "";
  avatarEl.innerHTML = avatar ? `<img src="${escapeAttr(avatar)}" style="width:100%;height:100%;object-fit:cover;" />` : escapeAttr(nickname.slice(0, 1));
  nameEl.textContent = nickname;
  const role = p.role || "";
  roleEl.innerHTML = role === "host" ? '<span class="tag blue">👑 호스트</span>'
    : role === "editor" ? '<span class="tag">🙋 동반인 · 수정 가능</span>'
    : role === "viewer" ? '<span class="tag">🙋 동반인 · 읽기 전용</span>' : '';
  const bio = p.bio !== undefined ? p.bio : (isMe ? myProfile.bio : "");
  const likes = Array.isArray(p.likes) ? p.likes : (isMe && Array.isArray(myProfile.likes) ? myProfile.likes : []);
  bioEl.textContent = bio || "아직 소개글이 없어요.";
  likesEl.innerHTML = likes.length ? likes.map(k => `<span class="chip">${escapeAttr(likeLabel(k))}</span>`).join("") : "";
  noteEl.textContent = "";
  document.getElementById("user-profile-modal").classList.add("open");
  // 최신 클라우드 프로필이 있으면 소개·취향을 채워 준다
  const cloud = await fetchCloudProfileRow(nickname);
  if (!cloud) { if (!bio && !likes.length) noteEl.textContent = "저장된 소개가 아직 없어요."; return; }
  if (!document.getElementById("user-profile-modal")?.classList.contains("open")) return;
  if (cloud.bio) bioEl.textContent = cloud.bio;
  if (Array.isArray(cloud.likes) && cloud.likes.length) likesEl.innerHTML = cloud.likes.map(k => `<span class="chip">${escapeAttr(likeLabel(k))}</span>`).join("");
  if (cloud.avatar && !avatar) avatarEl.innerHTML = `<img src="${escapeAttr(cloud.avatar)}" style="width:100%;height:100%;object-fit:cover;" />`;
  noteEl.textContent = "☁️ 최신 프로필을 불러왔어요.";
}

// 이 기기에 저장된 프로필 목록 — 원클릭 전환 / 목록에서 빼기
export function renderSavedProfilesBox() {
  const box = document.getElementById("prof-saved-box");
  const listEl = document.getElementById("prof-saved-list");
  if (!box || !listEl) return;
  const list = getSavedProfiles();
  if (!list.length) { box.style.display = "none"; listEl.innerHTML = ""; return; }
  box.style.display = "block";
  listEl.innerHTML = list.map(p => {
    const isMe = Boolean(myProfile && myProfile.id === p.id);
    return `
          <div class="expense-item" style="padding:7px 0;align-items:center;">
            <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:0;">
              <div class="avatar-md" style="width:30px;height:30px;font-size:13px;">${p.avatar ? `<img src="${escapeAttr(p.avatar)}" style="width:100%;height:100%;object-fit:cover;" />` : escapeAttr((p.nickname || "?").slice(0, 1))}</div>
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeAttr(p.nickname)} ${isMe ? '<span class="tag blue" style="font-size:10px;">현재</span>' : ""}</div>
              </div>
            </div>
            <div style="display:flex;gap:4px;flex-shrink:0;">
              ${isMe ? "" : `<button class="btn btn-primary btn-sm" onclick="switchProfile('${escapeAttr(p.id)}')">전환</button>`}
              <button class="btn btn-soft btn-sm" onclick="forgetProfile('${escapeAttr(p.id)}')" title="이 기기 목록에서만 빼기">${isMe ? "로그아웃" : "빼기"}</button>
            </div>
          </div>`;
  }).join("");
}

export function toggleProfileForm(show, mode) {
  const form = document.getElementById("prof-form-box");
  const addRow = document.getElementById("prof-add-row");
  if (form) form.style.display = show ? "block" : "none";
  if (addRow) addRow.style.display = show ? "none" : "block";
  if (show) {
    const nextMode = mode || "create";
    profileCreateFresh = nextMode === "create";
    setProfileMode(nextMode);
    if (nextMode === "create") {
      const nick = document.getElementById("prof-nickname");
      if (nick) { nick.value = ""; nick.focus(); }
      const pw = document.getElementById("prof-password");
      if (pw) pw.value = "";
    }
  }
}

export function openProfileModal(forced = false, defaultMode = "create") {
  mountProfileSheet("modal");
  draftAvatarDataUrl = myProfile.avatar || "";
  document.getElementById("prof-nickname").value = myProfile.nickname || "";
  document.getElementById("prof-password").value = "";
  document.getElementById("prof-close-btn").style.display = forced ? "none" : "inline-flex";
  const prev = document.getElementById("prof-avatar-preview");
  prev.innerHTML = draftAvatarDataUrl ? `<img src="${draftAvatarDataUrl}" style="width:100%;height:100%;object-fit:cover;" />` : "👤";
  profileCreateFresh = false;
  setProfileMode(defaultMode);
  renderSavedProfilesBox();
  const saved = getSavedProfiles();
  // 저장된 프로필이 있으면 목록을 먼저 보여 주고, 폼은 접어 둔다(필요할 때 '➕'로 편다)
  const showFormFirst = !myProfile.nickname || !saved.length;
  toggleProfileForm(showFormFirst);
  if (showFormFirst) profileCreateFresh = !myProfile.nickname;
  renderMyPageBox();
  document.getElementById("trip-gone-modal")?.classList.remove("open");
  document.getElementById("join-modal")?.classList.remove("open");
  document.body.classList.remove("trip-is-gone");
  document.getElementById("profile-modal").classList.add("open");
}
export function closeProfileModal() {
  document.getElementById("profile-modal").classList.remove("open");
  // 마이 탭을 보고 있었다면 이어서 탭 화면으로 돌려 둔다
  if (document.getElementById("tab-mypage")?.classList.contains("active")) {
    mountProfileSheet("tab");
    const closeBtn = document.getElementById("prof-close-btn");
    if (closeBtn) closeBtn.style.display = "none";
  }
  setTimeout(() => { try { checkTripGoneGate(); } catch {} }, 30);
}

/* =====================================================================
   프로필 전환 · 로그아웃 · 새 프로필 시작
   ===================================================================== */
/* 💌 초대 링크(?trip=…&invite=1)로 들어온 뒤 기존 프로필을 불러오거나
   기기 저장 프로필로 전환하면, 예전에 보던 여행으로 튀지 않고 초대받은
   여행을 그대로 연다. 멤버·호스트가 아니면 checkInviteFlow 가 '입장 요청' 창을 띄운다. */
export function isInviteEntry() {
  return Boolean(isInviteLink && urlTripParam && !inviteEntryDismissed);
}
/* ?trip=… 링크로 들어온 상태인지 — 동반인 초대(invite=1)가 아니어도 링크가 가리키는 여행이 우선이다.
   예전에는 프로필을 불러오는 순간 '가장 최근 내 여행'으로 튀어서, 공유 링크로 들어온 사람과
   동행인은 여행을 못 보고 링크(특히 💌 초대 링크)를 다시 받아야 했다. */
export function isUrlTripEntry() {
  return Boolean(urlTripParam && !inviteEntryDismissed);
}

/* 링크가 가리키는 여행으로 다시 붙는다(내 기기 저장본 + 클라우드 최신 상태 불러오기) */
export async function openUrlTripForProfile() {
  isNewFlow = false;
  pendingNewTripSetup = false;
  entryChoiceDone = true;
  const targetTripId = urlTripParam;
  if (!targetTripId) return;
  await switchTrip(targetTripId);
  // switchTrip 이 공유 URL로 바꾸면서 invite 파라미터를 지우므로 링크 상태를 되살린다
  try {
    const u = new URL(location.href);
    u.searchParams.set("trip", targetTripId);
    if (isInviteLink) u.searchParams.set("invite", "1");
    u.searchParams.delete("new");
    history.replaceState(null, "", u.toString());
  } catch (e) { console.warn("entry url", e); }
  renderAll();
  checkLockScreen();
  checkTripGoneGate();
  checkInviteFlow();   // 이 여행의 멤버·호스트가 아니면 여기서 입장 요청 창이 열린다
  updateAccessGate();
}
// 예전 이름(초대 링크 전용) — 이제는 링크가 가리키는 여행이면 모두 같은 흐름을 탄다
export async function openInvitedTripForProfile() { return openUrlTripForProfile(); }

export async function loadProfileTripsOrFresh() {
  // 링크(?trip=…)로 들어온 상태라면 내 여행 목록이 아니라 링크가 가리키는 여행을 유지한다
  if (isUrlTripEntry()) { await openUrlTripForProfile(); return; }
  const pool = await loadMyTripPool();
  if (pool.length) {
    await switchTrip(pool[0].syncId);
    document.querySelector('.nav-btn[data-tab="home"]')?.click();
    renderMyTrips();
    renderTripsModalList();
    return;
  }
  goToFreshStart();
}

export async function switchProfile(profileId) {
  const prof = getSavedProfiles().find(p => p.id === profileId);
  if (!prof) return alert("이 기기에 저장된 프로필을 찾지 못했어요.");
  if (myProfile && myProfile.id === prof.id) return closeProfileModal();
  stopCloudChannel();
  editMode = false;
  myProfile = { id: prof.id, nickname: prof.nickname, avatar: prof.avatar || "", passHash: prof.passHash || "", bio: prof.bio || "", likes: Array.isArray(prof.likes) ? prof.likes.slice() : [] };
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(myProfile)); } catch {}
  addSavedProfile(myProfile);
  profileCreateFresh = false;
  closeProfileModal();
  isNewFlow = false;
  entryChoiceDone = true;
  pendingNewTripSetup = false;
  const cleanUrl = new URL(location.href);
  cleanUrl.searchParams.delete("new");
  // 링크가 가리키는 여행(?trip=)은 지우지 않는다 — 프로필만 바꿔도 같은 여행으로 들어가야 한다
  if (!urlTripParam) {
    cleanUrl.searchParams.delete("invite");
    cleanUrl.searchParams.delete("trip");
  }
  history.replaceState(null, "", cleanUrl.toString());
  renderHeader();
  renderMyTrips();
  renderTripsModalList();
  await loadProfileTripsOrFresh();
  renderHeader();
  updateAccessGate();
}

// 이 기기 목록에서 프로필만 빼기(서버·여행 데이터는 그대로)
export async function forgetProfile(profileId) {
  const prof = getSavedProfiles().find(p => p.id === profileId);
  if (!prof) return;
  const isCurrent = Boolean(myProfile && myProfile.id === profileId);
  if (isCurrent) return logoutCurrentProfile();
  removeSavedProfile(profileId);
  renderSavedProfilesBox();
  if (!getSavedProfiles().length) toggleProfileForm(true);
}

export async function logoutCurrentProfile() {
  if (!myProfile || !myProfile.nickname) return;
  const ok = await askDangerConfirm({
    title: "🚪 이 기기에서 로그아웃할까요?",
    desc: "현재 프로필을 이 기기 목록에서 빼는 거예요.",
    detail: "🛡️ <b>유지됨</b> — 클라우드 프로필, 내가 만든 여행, 동반인 여행이 모두 그대로 남아 있어요.<br>🗑️ <b>이 기기에서 지워짐</b> — 저장된 프로필 목록과 이 기기의 로그인 상태(나중에 다시 불러올 수 있어요).",
    confirmLabel: "🚪 로그아웃"
  });
  if (!ok) return;
  removeSavedProfile(myProfile.id);
  stopCloudChannel();
  try { localStorage.removeItem(PROFILE_KEY); } catch {}
  myProfile = loadMyProfile();
  closeProfileModal();
  alert("이 기기에서 로그아웃했어요. 여행 데이터와 클라우드 프로필은 그대로예요.");
  // 초대 링크로 들어와 있던 중이면 로그아웃 후에도 초대받은 여행 화면으로 돌아온다
  if (isInviteEntry()) location.replace(`${location.pathname}?trip=${encodeURIComponent(urlTripParam)}&invite=1`);
  else location.replace(location.pathname);
}

export function chooseEntry(kind) {
  entryChoiceDone = true;
  document.getElementById("entry-chooser-modal")?.classList.remove("open");
  if (kind === "new") {
    isNewFlow = true;
    pendingNewTripSetup = true;
    openProfileModal(true, "create");
    toggleProfileForm(true, "create");
    return;
  }
  isNewFlow = true;
  pendingNewTripSetup = false; // 기존 이용자는 프로필을 불러온 뒤 내 여행으로 간다
  openProfileModal(true, "login");
  toggleProfileForm(true, "login");
}

export function switchProfileFromJoin() {
  document.getElementById("join-modal")?.classList.remove("open");
  openProfileModal(false);
}

export function exitJoinGate() {
  document.getElementById("join-modal")?.classList.remove("open");
  // '내 여행으로'로 초대 화면을 벗어났다면, 이후 프로필 전환은 원래대로 내 여행을 연다
  inviteEntryDismissed = true;
  const list = getMyTrips().filter(t => t && t.syncId && t.syncId !== currentSyncId);
  // 동반인으로만 들어가 있던 여행이 아니라 내(호스트) 여행 중 가장 최근 것을 연다
  const mine = list.filter(t => tripRoleOf(t.syncId) !== "guest");
  const pool = mine.length ? mine : list;
  pool.sort((a, b) => tripRecencyScore(b) - tripRecencyScore(a));
  const fallback = pool[0];
  if (fallback) {
    switchTrip(fallback.syncId);
    return;
  }
  if (typeof openTripsModal === "function") {
    openTripsModal();
  } else {
    openTripTypeModal();
  }
}

export function showProfError(text) {
  const msg = document.getElementById("prof-msg");
  if (!msg) return alert(text);
  msg.textContent = text;
  msg.style.display = "block";
}

export function ensureSbClient() {
  if (!sbClient && window.supabase) {
    sbClient = window.supabase.createClient(DEFAULT_SB.url, DEFAULT_SB.key);
  }
  return sbClient;
}

/* =====================================================================
   내 프로필 삭제(탈퇴) — 호스트 여행 삭제 · 동반인 여행 나가기 · 프로필 지우기
   ===================================================================== */
export async function deleteCloudProfileRow(nickname) {
  const key = "__profile__:" + String(nickname || "").toLowerCase();
  if (!window.supabase) return { ok: false, error: "클라우드 모듈을 불러오지 못했어요" };
  let client = null;
  try { client = ensureSbClient() || window.supabase.createClient(DEFAULT_SB.url, DEFAULT_SB.key); } catch (e) { return { ok: false, error: String(e) }; }
  if (!client) return { ok: false, error: "클라우드 연결을 준비하지 못했어요" };
  try {
    const { data, error } = await client.from("trip_dashboards").delete().eq("sync_id", key).select("sync_id");
    if (!error && Array.isArray(data) && data.length) return { ok: true, mode: "delete" };
  } catch {}
  // RLS/권한으로 DELETE가 막히면 탈퇴 표시를 남겨 로그인이 되지 않게 한다
  const nowIso = new Date().toISOString();
  try {
    const { error: upErr } = await client.from("trip_dashboards").upsert({
      sync_id: key,
      data: { deleted: true, deletedAt: nowIso, nickname: nickname || "", kind: "profile" },
      updated_at: nowIso
    });
    if (upErr) return { ok: false, error: upErr.message };
    return { ok: true, mode: "soft" };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}

export function clearProfileLocalData(profileId) {
  const pid = profileId || myProfile.id;
  const drop = [];
  let tripIds = [];
  try {
    const raw = JSON.parse(localStorage.getItem(tripsKeyFor(pid)) || "[]");
    tripIds = Array.isArray(raw) ? raw.filter(t => t && t.syncId).map(t => t.syncId) : [];
  } catch {}
  tripIds.forEach(id => drop.push(STORAGE_KEY + "_" + id));
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k === tripsKeyFor(pid) || k === deletedKeyFor(pid)) { drop.push(k); continue; }
      if (k.indexOf("trip_packing_") === 0 && k.slice(-(pid.length + 1)) === "_" + pid) { drop.push(k); continue; }
    }
  } catch {}
  drop.forEach(k => { try { localStorage.removeItem(k); } catch {} });
  try { localStorage.removeItem(PROFILE_KEY); } catch {}
  removeSavedProfile(pid);
  try { sessionStorage.clear(); } catch {}
}

export async function deleteMyProfile() {
  if (!myProfile || !myProfile.nickname) return alert("저장된 프로필이 없어요.");
  const ok = await askDangerConfirm({
    title: "🗑️ 정말 탈퇴할까요?",
    desc: "정말 프로필을 삭제(탈퇴)할까요? 내가 호스트인 여행은 모두 삭제되고, 동반인으로 참여한 여행에서는 나가게 되며, 저장된 프로필도 지워져요.",
    detail: "🗑️ <b>지워짐</b> — 내가 호스트인 여행 전부, 이 기기에 저장된 프로필·여행 목록·짐 목록, 클라우드 프로필(이 닉네임으로 다시 로그인할 수 없어요)<br>🚪 <b>나가기</b> — 동반인으로 참여한 여행(호스트의 계획은 그대로 유지돼요)",
    confirmLabel: "🗑️ 탈퇴"
  });
  if (!ok) return;
  const nick = myProfile.nickname;
  const btn = document.getElementById("prof-delete-btn");
  const prevTxt = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "정리하는 중..."; }
  const trips = getStoredTrips().slice(); // 목록에 실제로 있는 여행만(기본 데모·샘플 제외)
  let hostCount = 0, guestCount = 0, failed = 0;
  try {
    for (const t of trips) {
      const role = tripRoleOf(t.syncId);
      let res = null;
      try {
        res = role === "host" ? await deleteTripFromCloud(t.syncId) : await removeMeFromCloudTrip(t.syncId);
      } catch (e) { res = { ok: false, error: String((e && e.message) || e) }; }
      if (res && res.ok === false) failed++;
      if (role === "host") hostCount++;
      else if (!res || res.mode !== "noop") guestCount++; // 실제로 내 이름이 빠졌을 때만 센다
      addTripTombstone(t.syncId, role === "host" ? "deleted" : "left", t.title || "");
      removeTripFromMyTrips(t.syncId);
      try { localStorage.removeItem(STORAGE_KEY + "_" + t.syncId); } catch {}
    }
    if (sbChannel && sbClient) { try { sbClient.removeChannel(sbChannel); } catch {} sbChannel = null; }
    sbClient = null;
    const profRes = await deleteCloudProfileRow(nick);        if (profRes && profRes.ok === false) failed++;
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = prevTxt; }
  }
  clearProfileLocalData(myProfile.id);
  myProfile = loadMyProfile();
  draftAvatarDataUrl = "";
  const msg = `프로필을 삭제했어요.\n내가 만든 여행 ${hostCount}개를 삭제하고, 동반인 여행 ${guestCount}개에서 나왔어요.`
    + (failed ? `\n(클라우드에서 ${failed}건은 정리를 마치지 못했어요.)` : "");
  alert(msg);
  // 비공개 게이트(초기 프로필 설정) 화면으로 돌아간다
  location.replace(location.pathname);
}

export function handleAvatarUpload(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 96;
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext("2d");
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2, sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      draftAvatarDataUrl = canvas.toDataURL("image/jpeg", 0.78);
      document.getElementById("prof-avatar-preview").innerHTML = `<img src="${draftAvatarDataUrl}" style="width:100%;height:100%;object-fit:cover;" />`;
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

export async function submitProfileModal() {
  const nick = document.getElementById("prof-nickname").value.trim();
  const pw = document.getElementById("prof-password").value;
  if (!nick) return showProfError("닉네임을 입력해 주세요.");
  if (!pw) return showProfError("비밀번호를 입력해 주세요.");

  const btn = document.getElementById("prof-submit-btn");
  btn.disabled = true;
  const prevTxt = btn.textContent;
  btn.textContent = "확인 중...";
  const nickKey = "__profile__:" + nick.toLowerCase();
  const passHash = await sha256(pw);
  const client = ensureSbClient();

  try {
    if (profileModalMode === "login") {
      if (!client) { showProfError("클라우드 연결 중입니다. 잠시 후 다시 눌러주세요."); return; }
      const { data, error } = await client.from("trip_dashboards").select("data").eq("sync_id", nickKey).maybeSingle();
      if (error) { showProfError("불러오기 오류: " + error.message); return; }
      if (!data || !data.data) { showProfError("등록된 닉네임이 없어요. '새 프로필 만들기'로 먼저 만들어 주세요."); return; }
      if (data.data.deleted === true) { showProfError("탈퇴한 프로필이에요. '새 프로필 만들기'로 다시 시작해 주세요."); return; }
      if (data.data.passHash !== passHash) { showProfError("비밀번호가 맞지 않아요."); return; }
      myProfile = {
        id: data.data.id,
        nickname: data.data.nickname,
        avatar: data.data.avatar || "",
        passHash: data.data.passHash,
        bio: data.data.bio || "",
        likes: Array.isArray(data.data.likes) ? data.data.likes.slice() : []
      };
      localStorage.setItem(PROFILE_KEY, JSON.stringify(myProfile));
      addSavedProfile(myProfile);
      profileCreateFresh = false;
      entryChoiceDone = true;
      stopCloudChannel();
      closeProfileModal();
      await openMostRecentTrip();
      renderAll();
      checkInviteFlow();
      return;
    }

    // create / update mode
    const targetId = profileCreateFresh ? ("u_" + Math.random().toString(36).slice(2, 10)) : myProfile.id;
    if (client) {
      const { data: existing } = await client.from("trip_dashboards").select("data").eq("sync_id", nickKey).maybeSingle();
      if (existing && existing.data && existing.data.deleted !== true && existing.data.id !== targetId) {
        if (existing.data.passHash === passHash) {
          // Same nickname + same password -> log right in seamlessly!
          myProfile = {
            id: existing.data.id,
            nickname: existing.data.nickname,
            avatar: draftAvatarDataUrl || existing.data.avatar || "",
            passHash,
            bio: existing.data.bio || "",
            likes: Array.isArray(existing.data.likes) ? existing.data.likes.slice() : []
          };
          localStorage.setItem(PROFILE_KEY, JSON.stringify(myProfile));
          addSavedProfile(myProfile);
          profileCreateFresh = false;
          entryChoiceDone = true;
          stopCloudChannel();
          closeProfileModal();
          await openMostRecentTrip();
          renderAll();
          checkInviteFlow();
          return;
        }
        showProfError("이미 사용 중인 닉네임이에요. 내 프로필이라면 위에서 '🔑 기존 프로필 불러오기'를 눌러 주세요.");
        return;
      }
      const profileDoc = {
        id: targetId,
        nickname: nick,
        avatar: draftAvatarDataUrl || "",
        passHash,
        bio: myProfile.bio || "",
        likes: Array.isArray(myProfile.likes) ? myProfile.likes.slice() : [],
        updatedAt: new Date().toISOString()
      };
      await client.from("trip_dashboards").upsert({
        sync_id: nickKey,
        data: profileDoc,
        updated_at: new Date().toISOString()
      }, { onConflict: "sync_id" });
    }

    const prevId = myProfile.id;
    myProfile = { ...myProfile, id: targetId, nickname: nick, avatar: draftAvatarDataUrl || "", passHash };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(myProfile));
    addSavedProfile(myProfile);
    profileCreateFresh = false;
    entryChoiceDone = true;
    closeProfileModal();
    if (pendingNewTripSetup) {
      pendingNewTripSetup = false;
      openTripTypeModal();
      return;
    }
    if (targetId !== prevId) {
      // 기존에 보던 여행은 그대로 두고, 새 프로필의 여행 목록으로 넘어간다
      stopCloudChannel();
      isNewFlow = false;
      renderHeader();
      renderMyTrips();
      await loadProfileTripsOrFresh();
      return;
    }
    if (!state.meta.hostId && !isInviteLink) state.meta.hostId = myProfile.id;
    const meInMembers = (state.members || []).find(m => m.id === myProfile.id);
    if (meInMembers) { meInMembers.nickname = nick; meInMembers.avatar = myProfile.avatar; }
    saveState();
    checkInviteFlow();
  } finally {
    btn.disabled = false;
    btn.textContent = prevTxt;
  }
}

export function openInviteShare() {
  const u = new URL(location.href);
  u.searchParams.set("trip", currentSyncId);
  u.searchParams.set("invite", "1");
  const url = u.toString();
  document.getElementById("share-lock-note").textContent = "💌 동반인 초대 링크입니다. 상대방이 접속 후 승인 요청을 보내면 수정 권한을 골라 승인할 수 있어요.";
  document.getElementById("share-sms-link").href = `sms:?&body=${encodeURIComponent(`[${state.meta.title}] 동반인 초대 링크\n${url}`)}`;
  window._customShareUrl = url;
  window._customShareUrlTrip = currentSyncId;
  document.getElementById("share-modal").classList.add("open");
}

export function openMembersModal() {
  renderMembersModal();
  document.getElementById("members-modal").classList.add("open");
}
export function closeMembersModal() { document.getElementById("members-modal").classList.remove("open"); }

export function renderMembersModal() {
  const pendBox = document.getElementById("members-pending-box");
  const listBox = document.getElementById("members-list-box");
  const reqs = state.joinRequests || [];
  if (isHost() && reqs.length) {
    pendBox.innerHTML = `<div style="font-size:12.5px;font-weight:800;color:var(--danger);margin-bottom:6px;">🔔 승인 대기 요청 (${reqs.length}건)</div>` +
      reqs.map(r => `
            <div class="card" style="padding:10px;margin-bottom:6px;background:var(--warn-bg);border-color:#fde68a;">
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                <div class="avatar-md">${r.avatar ? `<img src="${r.avatar}" style="width:100%;height:100%;object-fit:cover;" />` : (r.nickname || "?").slice(0,1)}</div>
                <div style="font-weight:800;font-size:13.5px;">${r.nickname} 님이 동반인 승인을 요청했어요</div>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-primary btn-sm" style="flex:1;" onclick="approveMember('${r.id}','editor')">승인 (수정 가능)</button>
                <button class="btn btn-soft btn-sm" style="flex:1;" onclick="approveMember('${r.id}','viewer')">승인 (읽기 전용)</button>
                <button class="btn btn-danger btn-sm" onclick="rejectMember('${r.id}')">거절</button>
              </div>
            </div>
          `).join("");
  } else {
    pendBox.innerHTML = "";
  }

  const members = state.members || [];
  const hostProf = (state.meta && state.meta.hostProfile) || {};
  listBox.innerHTML = `<div style="font-size:12.5px;font-weight:800;color:var(--muted);margin-bottom:6px;">등록된 동반인 (${members.length + 1}명)</div>` +
    `<div class="expense-item" style="padding:6px 0;cursor:pointer;" onclick="openUserProfileCard(${escapeAttr(JSON.stringify({ id: (state.meta && state.meta.hostId) || "", nickname: hostProf.nickname || (isHost() ? myProfile.nickname : "호스트"), avatar: hostProf.avatar || (isHost() ? myProfile.avatar : ""), bio: hostProf.bio || "", likes: hostProf.likes || [], role: "host" }))})">
          <div style="display:flex;align-items:center;gap:8px;">
            <div class="avatar-md">${isHost() && myProfile.avatar ? `<img src="${myProfile.avatar}" style="width:100%;height:100%;object-fit:cover;" />` : (hostProf.avatar && !isHost() ? `<img src="${escapeAttr(hostProf.avatar)}" style="width:100%;height:100%;object-fit:cover;" />` : "👑")}</div>
            <div><div style="font-weight:700;font-size:13.5px;">호스트 ${(hostProf.nickname || (isHost() ? myProfile.nickname : "")) ? `(${escapeAttr(hostProf.nickname || myProfile.nickname)})` : ""}</div><div style="font-size:11px;color:var(--muted);">전체 관리 권한 · 눌러서 프로필 보기</div></div>
          </div>
          <span class="tag blue">호스트</span>
        </div>` +
    members.map(m => `
          <div class="expense-item" style="padding:6px 0;cursor:pointer;" onclick="openUserProfileCard(${escapeAttr(JSON.stringify({ id: m.id, nickname: m.nickname || "", avatar: m.avatar || "", bio: m.bio || "", likes: m.likes || [], role: m.role || "viewer" }))})">
            <div style="display:flex;align-items:center;gap:8px;flex:1;">
              <div class="avatar-md">${m.avatar ? `<img src="${escapeAttr(m.avatar)}" style="width:100%;height:100%;object-fit:cover;" />` : escapeAttr((m.nickname || "?").slice(0,1))}</div>
              <div>
                <div style="font-weight:700;font-size:13.5px;">${escapeAttr(m.nickname || "")}</div>
                <div style="font-size:11px;color:var(--muted);">${m.role === "editor" ? "공동 편집 가능" : "읽기 전용"} · 눌러서 프로필 보기</div>
              </div>
            </div>
            ${isHost() ? `<button class="btn btn-soft btn-sm" onclick="event.stopPropagation();toggleMemberRole('${m.id}')">${m.role === "editor" ? "읽기전용으로" : "수정권한 주기"}</button>
              <button class="btn btn-danger btn-sm" onclick="event.stopPropagation();removeMember('${m.id}')">제외</button>` : `<span class="tag">${m.role === "editor" ? "수정 가능" : "읽기 전용"}</span>`}
          </div>
        `).join("");
}

export function approveMember(reqId, role) {
  const req = (state.joinRequests || []).find(r => r.id === reqId);
  if (!req) return;
  state.joinRequests = state.joinRequests.filter(r => r.id !== reqId);
  state.members = (state.members || []).filter(m => m.id !== reqId);
  state.members.push({ id: req.id, nickname: req.nickname, avatar: req.avatar, role });
  renderMembersModal();
  saveState();
}
export function rejectMember(reqId) {
  state.joinRequests = (state.joinRequests || []).filter(r => r.id !== reqId);
  renderMembersModal();
  saveState();
}
export function toggleMemberRole(mid) {
  const m = (state.members || []).find(x => x.id === mid);
  if (m) m.role = m.role === "editor" ? "viewer" : "editor";
  renderMembersModal();
  saveState();
}
export function removeMember(mid) {
  state.members = (state.members || []).filter(x => x.id !== mid);
  renderMembersModal();
  saveState();
}

/* ⏳ 동반인 승인을 기다리는 동안 클라우드를 가끔 다시 받아온다.
   실시간(realtime) 연결이 끊긴 기기(배경에 있던 휴대폰·화면 잠금)에서도
   호스트가 승인하면 새로고침·링크 재전송 없이 일정이 열리도록. */
export let joinWaitTimer = null;
export function startJoinWaitPolling() {
  if (joinWaitTimer) return;
  joinWaitTimer = setInterval(() => {
    if (document.hidden) return;
    if (!document.getElementById("join-modal")?.classList.contains("open")) { stopJoinWaitPolling(); return; }
    pullFromCloud(true).catch(() => {});
  }, 10000);
}
export function stopJoinWaitPolling() {
  if (joinWaitTimer) { clearInterval(joinWaitTimer); joinWaitTimer = null; }
}
// 휴대폰으로 돌아왔을 때 대기 중인 승인이 이미 처리됐는지 바로 확인
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (document.getElementById("join-modal")?.classList.contains("open")) {
    try { pullFromCloud(true); } catch (e) {}
  }
});

export function updateAccessGate() {
  if (!splashDone) return;
  const jm = document.getElementById("join-modal");
  // 새 여행 선택·설정 창이 떠 있는 동안에는 승인 요청 창을 겹쳐 띄우지 않는다
  const newTripFlowOpen = ["trip-type-modal", "new-trip-setup-modal", "overseas-setup-modal", "profile-modal", "trips-modal", "entry-chooser-modal"]
    .some(id => document.getElementById(id)?.classList.contains("open"));
  if (newTripFlowOpen) {
    if (jm) jm.classList.remove("open");
    document.getElementById("trip-gone-modal")?.classList.remove("open");
    document.getElementById("entry-chooser-modal")?.classList.remove("open");
    return;
  }
  if (isNewFlow && !entryChoiceDone) {
    document.body.classList.remove("unlocked");
    if (jm) jm.classList.remove("open");
    document.getElementById("welcome-host-modal")?.classList.remove("open");
    document.getElementById("entry-chooser-modal")?.classList.add("open");
    return;
  }
  if (!myProfile.nickname) {
    document.body.classList.remove("unlocked");
    if (jm) jm.classList.remove("open");
    openProfileModal(true);
    return;
  }
  if (pendingNewTripSetup) {
    pendingNewTripSetup = false;
    openTripTypeModal();
    return;
  }
  const needsApproval = Boolean(
    !isTripTombstoned(currentSyncId) && !(state && state.deleted === true) && (
      (state.meta && state.meta.hostId && !isHost() && !(state.members || []).some(m => m.id === myProfile.id)) ||
      // 초대 링크로 받은 '그 여행'을 보고 있을 때만 동반인 승인 게이트를 적용한다
      // (다른 내 여행으로 넘어간 뒤에는 게이트가 따라가지 않는다)
      (isInviteEntry() && currentSyncId === urlTripParam && !isHost() && !(state.members || []).some(m => m.id === myProfile.id))
    )
  );
  if (needsApproval) {
    document.body.classList.remove("unlocked");
    if (jm) {
      document.getElementById("join-trip-desc").textContent = `${myProfile.nickname} 님으로 여행 동반인 참여 승인을 요청합니다. 승인 전까지 일정 내용은 비공개로 보호됩니다.`;
      const alreadyPending = (state.joinRequests || []).some(r => r.id === myProfile.id);
      const box = document.getElementById("join-status-box");
      if (alreadyPending) {
        box.innerHTML = `<div style="padding:12px;background:var(--ocean-soft);border-radius:10px;font-size:13px;font-weight:700;color:var(--ocean-dark);text-align:center;">⏳ 호스트의 승인을 기다리는 중입니다...<br><span style="font-size:11.5px;font-weight:500;">승인되면 자동으로 일정이 열려요!</span></div>`;
        startJoinWaitPolling();
      } else {
        box.innerHTML = `<button class="btn btn-primary" style="width:100%;" onclick="sendJoinRequest()">🙋 호스트에게 동반인 승인 요청 보내기</button>`;
      }
      jm.classList.add("open");
    }
    return;
  }
  if (jm) jm.classList.remove("open");
  stopJoinWaitPolling();
  checkTripGoneGate();
  const wasLocked = !document.body.classList.contains("unlocked");
  document.body.classList.add("unlocked");
  if (wasLocked && typeof dayMap !== "undefined" && dayMap) {
    setTimeout(() => dayMap.invalidateSize(), 60);
  }
  try { updateDayFloatBar(); } catch {}
  if (wasLocked) setTimeout(() => { try { renderHome(); } catch (e) {} }, 80);
}

export function checkInviteFlow() {
  updateAccessGate();
}

export function sendJoinRequest() {
  state.joinRequests = (state.joinRequests || []).filter(r => r.id !== myProfile.id);
  state.joinRequests.push({ id: myProfile.id, nickname: myProfile.nickname, avatar: myProfile.avatar, requestedAt: new Date().toISOString() });
  saveState();
  checkInviteFlow();
}

/* Share & Password Lock & New Trip */
export function getShareUrl() {
  // 초대 링크를 만들었던 그 여행에서만 재사용한다 — 다른 여행으로 넘어간 뒤에는 이 여행의 URL
  if (window._customShareUrl && window._customShareUrlTrip === currentSyncId) return window._customShareUrl;
  const u = new URL(location.href);
  u.searchParams.delete("invite");
  u.searchParams.set("trip", currentSyncId);
  return u.toString();
}
export function openShareModal() {
  window._customShareUrl = null;
  window._customShareUrlTrip = "";
  const url = getShareUrl();
  document.getElementById("share-lock-note").textContent = state.meta.passHash
    ? "🔒 비밀번호가 설정된 여행입니다. 받는 분께 비밀번호도 함께 알려주세요."
    : "🌐 비밀번호 없이 링크만으로 바로 볼 수 있는 여행입니다.";
  document.getElementById("share-sms-link").href = `sms:?&body=${encodeURIComponent(`[${state.meta.title}] 여행 일정 & 경비 대시보드\n${url}`)}`;
  document.getElementById("share-modal").classList.add("open");
}
export function closeShareModal() { document.getElementById("share-modal").classList.remove("open"); }
export async function copyShareUrl() {
  await navigator.clipboard?.writeText(getShareUrl());
  alert("공유 링크가 복사되었습니다!");
  closeShareModal();
}
export async function shareViaNative() {
  const url = getShareUrl();
  if (navigator.share) {
    try {
      await navigator.share({ title: state.meta.title, text: `${state.meta.title} 일정 & 경비`, url });
      closeShareModal();
    } catch {}
  } else {
    await navigator.clipboard?.writeText(url);
    alert("이 기기에서는 앱 공유창이 지원되지 않아 링크를 복사했어요. 카카오톡에 바로 붙여넣어 주세요!");
    closeShareModal();
  }
}
export function checkLockScreen() {
  const modal = document.getElementById("lock-modal");
  if (state.meta?.passHash && sessionStorage.getItem("unlocked_" + currentSyncId) !== state.meta.passHash) {
    document.getElementById("lock-trip-name").textContent = `${state.meta.title} (${currentSyncId})`;
    document.getElementById("lock-err").textContent = "";
    document.getElementById("lock-pw-input").value = "";
    modal.classList.add("open");
  } else {
    modal.classList.remove("open");
  }
}
export async function unlockTrip() {
  const pw = document.getElementById("lock-pw-input").value;
  const h = await sha256(pw);
  if (h === state.meta.passHash) {
    sessionStorage.setItem("unlocked_" + currentSyncId, h);
    document.getElementById("lock-modal").classList.remove("open");
  } else {
    document.getElementById("lock-err").textContent = "비밀번호가 맞지 않습니다.";
  }
}