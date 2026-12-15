// @module src/ui/auth.js
// 정식 로그인 화면 — 이메일 회원가입 · 로그인 · 로그아웃 · 비밀번호 재설정
// + 내 계정 여행 목록 · 지금 여행 계정에 저장 · 기존 여행 가져오기 · 초대 참여 요청

import { PROFILE_KEY } from "../config/constants.js";
import { isInviteLink } from "../state/appState.js";
import { AUTH_MIN_PASSWORD, AUTH_SERVICE_NAME, displayNameOf, emailOf, getSession, isAuthAvailable, isRecoveryLink, isValidEmail, onAuthChange, passwordProblem, sendPasswordReset, signIn, signOut, signUp, updatePassword } from "../services/auth.js";
import { ACCOUNT_STORAGE_NOT_READY, importLegacyTrips, listAccountTrips, openAccountTrip, requestJoinTrip, saveCurrentTripToAccount } from "../services/accountTrips.js";
import { escapeAttr, escapeHtmlText } from "../utils/format.js";
import { showAppToast } from "./modals.js";
import { renderHeader } from "./header.js";
import { closeProfileModal, updateAccessGate } from "./profile.js";
import { tripRoleOf } from "./trips.js";
import { renderAll } from "../main.js";

export const AUTH_MODES = ["login", "signup", "reset", "sent", "recovery", "account"];

let authModalMode = "login";
let authUser = null;              // 로그인한 사용자(Supabase user) 또는 null
let authMessage = "";             // 모달 안 안내 문구
let authMessageOk = false;
let authBusy = false;
let authAccountTrips = [];
let authAccountState = "idle";    // idle | loading | ready | error | notready | login
let authAccountError = "";
let authSignupSent = "";
let authInitDone = false;
let authPendingJoinTripId = "";

/* =====================================================================
   작은 도우미
   ===================================================================== */
function authEl(id) {
  return document.getElementById(id);
}

function authMsgHtml() {
  const color = authMessageOk ? "var(--success)" : "var(--danger)";
  const display = authMessage ? "block" : "none";
  return `<div id="auth-msg" style="font-size:11.5px;font-weight:700;color:${color};line-height:1.5;margin:2px 0 8px;display:${display};">${escapeHtmlText(authMessage)}</div>`;
}

function authSetMessage(text, ok) {
  authMessage = text || "";
  authMessageOk = Boolean(ok);
  const box = authEl("auth-msg");
  if (box) {
    box.textContent = authMessage;
    box.style.color = authMessageOk ? "var(--success)" : "var(--danger)";
    box.style.display = authMessage ? "block" : "none";
  }
}

export function currentAuthUser() {
  return authUser;
}

export function isSignedIn() {
  return Boolean(authUser && authUser.id);
}

export function authModeLabel(mode) {
  return ({
    login: "로그인",
    signup: "회원가입",
    reset: "비밀번호 재설정",
    sent: "메일을 보냈어요",
    recovery: "새 비밀번호 정하기",
    account: "내 계정"
  })[mode] || "로그인";
}

/* =====================================================================
   모달 열기/닫기
   ===================================================================== */
export function openAuthModal(mode) {
  const modal = authEl("auth-modal");
  if (!modal) return;
  authModalMode = AUTH_MODES.includes(mode) ? mode : (isSignedIn() ? "account" : "login");
  authMessage = "";
  authMessageOk = false;
  renderAuthBody();
  modal.classList.add("open");
  if (isSignedIn() && authModalMode === "account") refreshAccountTrips();
  if (!isAuthAvailable()) {
    authSetMessage("지금은 로그인 서버에 연결할 수 없어요. 인터넷 연결을 확인한 뒤 다시 열어 주세요.");
  }
}

export function closeAuthModal() {
  authEl("auth-modal")?.classList.remove("open");
}

export function setAuthMode(mode) {
  if (!AUTH_MODES.includes(mode)) return;
  authModalMode = mode;
  authMessage = "";
  authMessageOk = false;
  renderAuthBody();
  if (mode === "account") refreshAccountTrips();
}

/* =====================================================================
   모달 본문
   ===================================================================== */
const AUTH_FIELD_STYLE = "margin-bottom:7px;";

export function renderAuthBody() {
  const body = authEl("auth-body");
  if (!body) return;
  const title = authEl("auth-title");
  if (title) title.textContent = `🔐 ${authModeLabel(authModalMode)}`;
  const sub = authEl("auth-sub");

  if (authModalMode === "account") { body.innerHTML = accountBodyHtml(); if (sub) sub.textContent = `${AUTH_SERVICE_NAME} 계정`; return; }

  if (authModalMode === "sent") {
    if (sub) sub.textContent = "메일함을 확인해 주세요";
    body.innerHTML = `
      <div style="font-size:12.5px;line-height:1.6;color:var(--text);">
        <b>${escapeHtmlText(authSignupSent)}</b> 로 안내 메일을 보냈어요.<br>
        메일 안의 링크를 누르면 ${authSignupSent ? "가입" : ""}이 끝나고 앱으로 돌아옵니다. (스팸함도 확인해 주세요!)
      </div>
      ${authMsgHtml()}
      <div style="font-size:11px;color:var(--muted);line-height:1.5;margin-top:10px;">메일이 오지 않으면 잠시 뒤 다시 시도하거나, 운영자에게 알려 주세요.</div>
      <button class="btn btn-primary" style="width:100%;margin-top:12px;" onclick="setAuthMode('login')">로그인 화면으로</button>
      <button class="btn btn-soft btn-sm" style="width:100%;margin-top:6px;" onclick="closeAuthModal()">닫기</button>`;
    return;
  }

  if (authModalMode === "recovery") {
    if (sub) sub.textContent = "새 비밀번호를 정해 주세요";
    body.innerHTML = `
      <div style="font-size:11.5px;color:var(--muted);line-height:1.55;margin-bottom:10px;">재설정 링크로 들어오셨어요. 새 비밀번호를 정하면 바로 로그인돼요.</div>
      <input id="auth-newpw" class="input" type="password" placeholder="새 비밀번호 (${AUTH_MIN_PASSWORD}자 이상)" autocomplete="new-password" style="${AUTH_FIELD_STYLE}" />
      <input id="auth-newpw2" class="input" type="password" placeholder="새 비밀번호 확인" autocomplete="new-password" style="${AUTH_FIELD_STYLE}" />
      ${authMsgHtml()}
      <button class="btn btn-primary" style="width:100%;" onclick="submitAuthNewPassword()">비밀번호 변경하고 시작하기</button>`;
    return;
  }

  if (authModalMode === "reset") {
    if (sub) sub.textContent = "가입한 이메일로 재설정 링크를 보내 드려요";
    body.innerHTML = `
      <input id="auth-email" class="input" type="email" inputmode="email" placeholder="가입한 이메일" autocomplete="email" style="${AUTH_FIELD_STYLE}" />
      ${authMsgHtml()}
      <button class="btn btn-primary" style="width:100%;" onclick="submitAuthReset()">재설정 메일 받기</button>
      <div style="display:flex;gap:6px;margin-top:8px;">
        <button class="btn btn-soft btn-sm" style="flex:1;" onclick="setAuthMode('login')">← 로그인</button>
        <button class="btn btn-soft btn-sm" style="flex:1;" onclick="setAuthMode('signup')">회원가입</button>
      </div>`;
    return;
  }

  if (authModalMode === "signup") {
    if (sub) sub.textContent = "이메일 하나로 내 여행을 안전하게 보관해요";
    body.innerHTML = `
      <input id="auth-name" class="input" placeholder="닉네임 (선택 · 비우면 이메일 앞부분)" maxlength="20" autocomplete="nickname" style="${AUTH_FIELD_STYLE}" />
      <input id="auth-email" class="input" type="email" inputmode="email" placeholder="이메일" autocomplete="email" style="${AUTH_FIELD_STYLE}" />
      <input id="auth-pw" class="input" type="password" placeholder="비밀번호 (${AUTH_MIN_PASSWORD}자 이상)" autocomplete="new-password" style="${AUTH_FIELD_STYLE}" />
      <input id="auth-pw2" class="input" type="password" placeholder="비밀번호 확인" autocomplete="new-password" style="${AUTH_FIELD_STYLE}" />
      <label style="display:flex;align-items:flex-start;gap:7px;font-size:11px;color:var(--muted);line-height:1.5;margin:4px 0 8px;">
        <input id="auth-consent" type="checkbox" style="margin-top:2px;flex:0 0 auto;" />
        <span><button type="button" class="auth-inline-link" onclick="openTermsModal()">이용약관</button>과 <button type="button" class="auth-inline-link" onclick="openPrivacyModal()">개인정보처리방침</button>을 확인했고 이에 동의해요. (필수)</span>
      </label>
      ${authMsgHtml()}
      <button class="btn btn-primary" style="width:100%;" onclick="submitAuthSignup()">회원가입</button>
      <div style="display:flex;gap:6px;margin-top:8px;">
        <button class="btn btn-soft btn-sm" style="flex:1;" onclick="setAuthMode('login')">← 로그인</button>
        <button class="btn btn-soft btn-sm" style="flex:1;" onclick="setAuthMode('reset')">비밀번호 찾기</button>
      </div>`;
    return;
  }

  // login
  if (sub) sub.textContent = "이메일로 로그인하면 다른 기기에서도 이어서 볼 수 있어요";
  body.innerHTML = `
    <input id="auth-email" class="input" type="email" inputmode="email" placeholder="이메일" autocomplete="email" style="${AUTH_FIELD_STYLE}" />
    <input id="auth-pw" class="input" type="password" placeholder="비밀번호" autocomplete="current-password" style="${AUTH_FIELD_STYLE}" />
    ${authMsgHtml()}
    <button class="btn btn-primary" style="width:100%;" onclick="submitAuthLogin()">로그인</button>
    <div style="display:flex;gap:6px;margin-top:8px;">
      <button class="btn btn-soft btn-sm" style="flex:1;" onclick="setAuthMode('signup')">처음이에요 · 회원가입</button>
      <button class="btn btn-soft btn-sm" style="flex:1;" onclick="setAuthMode('reset')">비밀번호 찾기</button>
    </div>
    <div style="margin-top:14px;padding-top:10px;border-top:1px dashed var(--border);">
      <div style="font-size:10.5px;font-weight:700;color:var(--faint);letter-spacing:.02em;margin-bottom:6px;">소셜 로그인 준비 중</div>
      <div style="display:flex;gap:6px;">
        <button class="btn btn-soft btn-sm" style="flex:1;opacity:.55;cursor:not-allowed;" disabled>G 구글</button>
        <button class="btn btn-soft btn-sm" style="flex:1;opacity:.55;cursor:not-allowed;" disabled>💬 카카오</button>
      </div>
      <div style="font-size:10px;color:var(--faint);line-height:1.45;margin-top:5px;">지금은 이메일 로그인만 쓸 수 있어요. 구글·카카오 로그인은 다음 업데이트에서 열려요.</div>
    </div>
    <div style="font-size:10px;color:var(--faint);line-height:1.5;margin-top:10px;">
      계속하면 <button type="button" class="auth-inline-link" onclick="openTermsModal()">이용약관</button>과
      <button type="button" class="auth-inline-link" onclick="openPrivacyModal()">개인정보처리방침</button>에 동의하는 것으로 봐요.
    </div>`;
}

function accountBodyHtml() {
  const email = emailOf(authUser);
  const joined = authUser && authUser.created_at ? new Date(authUser.created_at) : null;
  const joinedText = joined ? `${joined.getFullYear()}.${String(joined.getMonth() + 1).padStart(2, "0")}.${String(joined.getDate()).padStart(2, "0")}` : "";
  const roleTag = (role) => role === "host" ? '<span class="tag blue" style="font-size:10px;">👑 호스트</span>' : '<span class="tag" style="font-size:10px;">🙋 동반인</span>';
  let listHtml = "";
  if (authAccountState === "loading") listHtml = '<div style="font-size:11.5px;color:var(--muted);padding:8px 0;">계정 여행을 불러오는 중…</div>';
  else if (authAccountState === "notready") listHtml = `<div style="font-size:11.5px;color:var(--warn);line-height:1.55;padding:8px 0;">${escapeHtmlText(ACCOUNT_STORAGE_NOT_READY)}</div>`;
  else if (authAccountState === "error") listHtml = `<div style="font-size:11.5px;color:var(--danger);line-height:1.55;padding:8px 0;">${escapeHtmlText(authAccountError || "목록을 불러오지 못했어요.")}</div>`;
  else if (!authAccountTrips.length) listHtml = '<div style="font-size:11.5px;color:var(--muted);line-height:1.55;padding:8px 0;">계정에 저장된 여행이 아직 없어요. 아래 <b>이 여행을 계정에 저장</b>을 눌러 보세요.</div>';
  else {
    listHtml = authAccountTrips.map((t) => {
      const dates = [t.startDate, t.endDate].filter(Boolean).join(" ~ ");
      return `<div class="expense-item" style="padding:7px 0;align-items:center;gap:8px;">
        <div style="flex:1;min-width:0;">
          <div style="font-size:12.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">🗺️ ${escapeHtmlText(t.title)} ${roleTag(t.role)}</div>
          <div style="font-size:10.5px;color:var(--muted);">${escapeHtmlText(dates || "날짜 미정")}</div>
        </div>
        <button class="btn btn-primary btn-sm" style="flex:0 0 auto;" onclick="accountOpenTrip('${escapeAttr(t.id)}')">열기</button>
      </div>`;
    }).join("");
  }
  const joinBlock = authPendingJoinTripId ? `
    <div style="margin-top:10px;padding:10px 11px;border:1px solid var(--ocean-border);border-radius:12px;background:var(--ocean-soft);">
      <div style="font-size:11.5px;font-weight:800;color:var(--ocean-dark);margin-bottom:4px;">🙋 초대받은 여행에 참여하기</div>
      <div style="font-size:10.5px;color:var(--muted);line-height:1.5;margin-bottom:6px;">지금 보고 있는 여행(<b>${escapeHtmlText(currentSyncId)}</b>)에 동반인으로 참여 요청을 보낼 수 있어요. 호스트가 승인하면 함께 편집할 수 있어요.</div>
      <button class="btn btn-primary btn-sm" style="width:100%;" onclick="accountRequestJoin()">동반인 참여 요청 보내기</button>
    </div>` : "";

  return `
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
      <div class="avatar-md" style="width:42px;height:42px;font-size:15px;">${authUser && authUser.user_metadata && authUser.user_metadata.avatar_url ? `<img src="${escapeAttr(authUser.user_metadata.avatar_url)}" style="width:100%;height:100%;object-fit:cover;" />` : "🙋"}</div>
      <div style="min-width:0;flex:1;">
        <div style="font-size:13px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtmlText(displayNameOf(authUser) || email.split("@")[0] || "내 계정")}</div>
        <div style="font-size:10.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtmlText(email)}${joinedText ? ` · ${joinedText} 가입` : ""}</div>
      </div>
    </div>
    ${authMsgHtml()}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">
      <button class="btn btn-primary btn-sm" onclick="accountSaveCurrentTrip()">☁️ 이 여행을 계정에 저장</button>
      <button class="btn btn-soft btn-sm" onclick="accountImportLegacy()">📥 기존 여행 가져오기</button>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin:2px 0 2px;">
      <div style="font-size:11.5px;font-weight:800;color:var(--ocean-dark);">📂 계정에 저장된 여행 ${authAccountTrips.length ? `<span style="color:var(--muted);font-weight:700;">(${authAccountTrips.length})</span>` : ""}</div>
      <button class="btn btn-soft btn-sm" style="padding:3px 8px;" onclick="refreshAccountTrips()">↻ 새로고침</button>
    </div>
    <div style="max-height:30vh;overflow-y:auto;">${listHtml}</div>
    ${joinBlock}
    <div style="height:1px;background:var(--border);margin:10px 0;"></div>
    <button class="btn btn-soft btn-sm" style="width:100%;" onclick="authLogout()">🚪 로그아웃</button>`;
}

/* =====================================================================
   로그인 · 가입 · 재설정
   ===================================================================== */
function authReadValue(id) {
  const el = authEl(id);
  return el && typeof el.value === "string" ? el.value : "";
}

export async function submitAuthLogin() {
  if (authBusy) return;
  const email = authReadValue("auth-email").trim();
  const pw = authReadValue("auth-pw");
  if (!isValidEmail(email)) return authSetMessage("이메일 주소를 다시 확인해 주세요.");
  if (!pw) return authSetMessage("비밀번호를 입력해 주세요.");
  authBusy = true;
  authSetMessage("로그인하는 중…", true);
  const res = await signIn(email, pw);
  authBusy = false;
  if (!res.ok) return authSetMessage(res.error || "로그인하지 못했어요.");
  applySignedInUser(res.user, res.user ? displayNameOf(res.user) : "");
  setAuthMode("account");
  showAppToast("로그인했어요. 내 여행을 계정에서 볼 수 있어요.");
  refreshAccountTrips();
}

export async function submitAuthSignup() {
  if (authBusy) return;
  const name = authReadValue("auth-name").trim();
  const email = authReadValue("auth-email").trim();
  const pw = authReadValue("auth-pw");
  const pw2 = authReadValue("auth-pw2");
  const consent = authEl("auth-consent");
  if (!isValidEmail(email)) return authSetMessage("이메일 주소를 다시 확인해 주세요.");
  const pwErr = passwordProblem(pw, "signup");
  if (pwErr) return authSetMessage(pwErr);
  if (pw !== pw2) return authSetMessage("비밀번호가 서로 달라요. 다시 확인해 주세요.");
  if (consent && !consent.checked) return authSetMessage("이용약관과 개인정보처리방침에 동의해 주세요.");
  authBusy = true;
  authSetMessage("가입하는 중…", true);
  const res = await signUp(email, pw, name);
  authBusy = false;
  if (!res.ok) return authSetMessage(res.error || "가입하지 못했어요.");
  if (res.session && res.user) {
    applySignedInUser(res.user, name);
    setAuthMode("account");
    showAppToast("가입 완료! 이 여행을 계정에 저장해 보세요.");
    refreshAccountTrips();
    return;
  }
  authSignupSent = email;
  setAuthMode("sent");
}

export async function submitAuthReset() {
  if (authBusy) return;
  const email = authReadValue("auth-email").trim();
  if (!isValidEmail(email)) return authSetMessage("이메일 주소를 다시 확인해 주세요.");
  authBusy = true;
  authSetMessage("메일을 보내는 중…", true);
  const res = await sendPasswordReset(email);
  authBusy = false;
  if (!res.ok) return authSetMessage(res.error || "메일을 보내지 못했어요.");
  authSignupSent = email;
  setAuthMode("sent");
  authSetMessage("", true);
}

export async function submitAuthNewPassword() {
  if (authBusy) return;
  const pw = authReadValue("auth-newpw");
  const pw2 = authReadValue("auth-newpw2");
  const pwErr = passwordProblem(pw, "reset");
  if (pwErr) return authSetMessage(pwErr);
  if (pw !== pw2) return authSetMessage("새 비밀번호가 서로 달라요. 다시 확인해 주세요.");
  authBusy = true;
  authSetMessage("변경하는 중…", true);
  const res = await updatePassword(pw);
  authBusy = false;
  if (!res.ok) return authSetMessage(res.error || "비밀번호를 바꾸지 못했어요.");
  await refreshAuthState();
  setAuthMode(isSignedIn() ? "account" : "login");
  showAppToast("비밀번호를 바꿨어요.");
}

export async function authLogout() {
  const res = await signOut();
  if (!res.ok) return authSetMessage(res.error || "로그아웃하지 못했어요.");
  authUser = null;
  authAccountTrips = [];
  authAccountState = "idle";
  authPendingJoinTripId = "";
  renderAccountBox();
  try { renderHeader(); } catch (e) {}
  setAuthMode("login");
  showAppToast("로그아웃했어요. 이 기기의 여행 데이터는 그대로 남아 있어요.");
}

/* =====================================================================
   로그인 상태 반영 — 프로필 닉네임·헤더·마이페이지 계정 칸
   ===================================================================== */
export function applySignedInUser(user, preferredName) {
  authUser = user || null;
  if (!authUser) return;
  // 이 기기 프로필과 계정을 연결해 둔다(닉네임이 비어 있으면 계정 이름으로 채운다)
  try {
    const prof = myProfile || {};
    let changed = false;
    if (!prof.nickname) {
      const name = String(preferredName || displayNameOf(authUser) || emailOf(authUser).split("@")[0] || "").slice(0, 20);
      if (name) { prof.nickname = name; changed = true; }
    }
    if (prof.authUserId !== authUser.id) { prof.authUserId = authUser.id; changed = true; }
    if (changed) {
      myProfile = prof;
      localStorage.setItem(PROFILE_KEY, JSON.stringify(prof));
      try { renderAll(); } catch (e) { console.warn("render after login", e); }
      // 첫 진입 프로필 창이 떠 있었다면, 로그인으로 닉네임이 정해졌으니 바로 여행 화면으로
      try {
        const pm = document.getElementById("profile-modal");
        if (pm && pm.classList.contains("open") && myProfile.nickname) {
          closeProfileModal();
          updateAccessGate();
        }
      } catch (e) { console.warn("close onboarding", e); }
    }
  } catch (e) { console.warn("link profile", e); }
  try { updateAuthJoinContext(); } catch (e) {}
  renderAccountBox();
  try { renderHeader(); } catch (e) {}
}

export async function refreshAuthState() {
  if (!isAuthAvailable()) {
    authUser = null;
    renderAccountBox();
    return { ok: false, error: "서버에 연결할 수 없어요." };
  }
  const ses = await getSession();
  if (!ses.ok) { authUser = null; renderAccountBox(); return ses; }
  authUser = ses.user || null;
  if (authUser) applySignedInUser(authUser);
  renderAccountBox();
  return ses;
}

/* =====================================================================
   마이페이지 안 계정 칸
   ===================================================================== */
export function renderAccountBox() {
  const box = authEl("acct-box");
  if (!box) return;
  if (isSignedIn()) {
    const email = emailOf(authUser);
    const name = displayNameOf(authUser) || email.split("@")[0];
    box.innerHTML = `
      <div style="font-size:11.5px;font-weight:800;color:var(--ocean-dark);margin-bottom:6px;">🔐 내 계정</div>
      <div style="display:flex;align-items:center;gap:8px;">
        <div class="avatar-md" style="width:32px;height:32px;font-size:13px;">🙋</div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:12.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtmlText(name)}</div>
          <div style="font-size:10.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtmlText(email)}</div>
        </div>
        <button class="btn btn-soft btn-sm" style="flex:0 0 auto;" onclick="openAuthModal('account')">계정 관리</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px;">
        <button class="btn btn-primary btn-sm" onclick="accountSaveCurrentTrip()">☁️ 이 여행 계정에 저장</button>
        <button class="btn btn-soft btn-sm" onclick="openAuthModal('account')">📂 계정 여행 보기</button>
      </div>
      <div style="font-size:10.5px;color:var(--muted);line-height:1.5;margin-top:6px;">계정에 저장하면 다른 기기에서도 같은 여행을 열 수 있어요. 기기에 있는 여행은 그대로 남아 있어요.</div>`;
    return;
  }
  box.innerHTML = `
    <div style="font-size:11.5px;font-weight:800;color:var(--ocean-dark);margin-bottom:6px;">🔐 내 계정</div>
    <div style="font-size:10.5px;color:var(--muted);line-height:1.55;margin-bottom:8px;">이메일로 로그인하면 내 여행이 계정에 저장돼 다른 기기에서도 이어서 볼 수 있어요. (지금처럼 닉네임만 쓰는 방식도 그대로 쓸 수 있어요.)</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
      <button class="btn btn-primary btn-sm" onclick="openAuthModal('login')">로그인</button>
      <button class="btn btn-soft btn-sm" onclick="openAuthModal('signup')">회원가입</button>
    </div>`;
}

/* =====================================================================
   계정 여행 목록 · 저장 · 가져오기
   ===================================================================== */
export async function refreshAccountTrips() {
  if (!isSignedIn()) { authAccountState = "login"; authAccountTrips = []; renderAuthBody(); return; }
  authAccountState = "loading";
  if (authModalMode === "account") renderAuthBody();
  const res = await listAccountTrips();
  if (!res.ok) {
    authAccountState = res.notReady ? "notready" : "error";
    authAccountError = res.error || "";
    authAccountTrips = [];
  } else {
    authAccountState = "ready";
    authAccountTrips = res.trips || [];
  }
  if (authModalMode === "account") renderAuthBody();
}

export async function accountSaveCurrentTrip() {
  const res = await saveCurrentTripToAccount();
  if (res.needLogin) { openAuthModal("login"); return; }
  const msg = res.ok
    ? (res.updated ? "이 여행을 계정에 최신 상태로 저장했어요." : "이 여행을 계정에 저장했어요. 이제 다른 기기에서도 열 수 있어요.")
    : (res.error || "저장하지 못했어요.");
  showAppToast(msg);
  if (authModalMode === "account") { authSetMessage(msg, Boolean(res.ok)); await refreshAccountTrips(); authSetMessage(msg, Boolean(res.ok)); }
}

export async function accountOpenTrip(tripId) {
  const trip = authAccountTrips.find((t) => t.id === tripId) || { id: tripId };
  const res = await openAccountTrip(trip);
  if (!res.ok) { authSetMessage(res.error || "여행을 열지 못했어요."); return; }
  closeAuthModal();
  showAppToast(`‘${res.title || "여행"}’을 열었어요.`);
}

export async function accountImportLegacy() {
  authSetMessage("기존 여행을 가져오는 중…", true);
  const res = await importLegacyTrips((p) => {
    if (authModalMode === "account") authSetMessage(`가져오는 중… (${p.index}/${p.total}) ${p.title}`, true);
  });
  if (res.needLogin) { openAuthModal("login"); return; }
  if (!res.ok) { authSetMessage(res.error || "가져오지 못했어요."); return; }
  const msg = res.imported
    ? `${res.imported}개 여행을 가져왔어요.` + (res.skipped ? ` (이미 있거나 동반인 여행 ${res.skipped}개는 건너뜀)` : "")
    : `가져올 새 여행이 없어요. (이미 ${res.skipped}개가 계정에 있어요)`;
  authSetMessage(msg, true);
  showAppToast(msg);
  await refreshAccountTrips();
  authSetMessage(msg, true);
}

export async function accountRequestJoin() {
  const ref = authPendingJoinTripId || currentSyncId;
  const res = await requestJoinTrip(ref);
  if (res.needLogin) { openAuthModal("login"); return; }
  const msg = res.ok ? "호스트에게 참여 요청을 보냈어요. 승인되면 함께 편집할 수 있어요." : (res.error || "요청을 보내지 못했어요.");
  authSetMessage(msg, Boolean(res.ok));
  showAppToast(msg);
}

/* 초대 링크로 들어온 여행이면 계정 화면에 '참여 요청' 칸을 띄운다 */
export function updateAuthJoinContext() {
  const ref = String(currentSyncId || "");
  const notMember = (() => {
    try { return tripRoleOf(ref) === "guest"; } catch (e) { return false; }
  })();
  authPendingJoinTripId = (isInviteLink || notMember) && ref ? ref : "";
}

/* =====================================================================
   부팅 — 세션 확인 · 로그인 상태 구독 · 비밀번호 재설정 링크 처리
   ===================================================================== */
export async function initAuth() {
  if (authInitDone) return;
  authInitDone = true;
  updateAuthJoinContext();
  renderAccountBox();
  if (!isAuthAvailable()) return;      // 오프라인·CDN 실패 시 조용히 넘어간다
  try {
    onAuthChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        authUser = session ? session.user : authUser;
        authModalMode = "recovery";
        openAuthModal("recovery");
        return;
      }
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
        if (session && session.user) {
          const changed = !authUser || authUser.id !== session.user.id;
          applySignedInUser(session.user);
          if (changed) refreshAccountTrips();
        }
        return;
      }
      if (event === "SIGNED_OUT") {
        authUser = null;
        authAccountTrips = [];
        authAccountState = "idle";
        renderAccountBox();
        try { renderHeader(); } catch (e) {}
      }
    });
  } catch (e) { console.warn("auth listener", e); }

  const ses = await getSession();
  if (ses.ok && ses.user) {
    applySignedInUser(ses.user);
  } else {
    authUser = null;
    renderAccountBox();
  }
  // 비밀번호 재설정 링크로 들어왔으면 새 비밀번호 화면을 바로 띄운다
  if (isRecoveryLink()) {
    setTimeout(() => openAuthModal("recovery"), 400);
  }
}


