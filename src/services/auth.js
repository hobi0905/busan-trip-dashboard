// @module src/services/auth.js
// 정식 로그인(이메일) — Supabase Auth 래퍼
// 회원가입 · 로그인 · 로그아웃 · 비밀번호 재설정 · 세션 확인을 한 곳에 모은다.
// 화면(모달)은 src/ui/auth.js 가 맡고, 여기서는 Supabase 와 주고받는 일만 한다.

import { DEFAULT_SB } from "../config/constants.js";

export const AUTH_MIN_PASSWORD = 8;
export const AUTH_SERVICE_NAME = "완벽한 여행을 위한";

let sharedClient = null;
let sharedClientUrl = "";
let sharedClientKey = "";

/* Supabase 클라이언트는 앱 전체가 하나만 쓴다.
   (여러 개를 만들면 로그인 세션 저장소가 서로 엇갈려 로그아웃이 되살아날 수 있다) */
export function getSupabaseClient(url, key) {
  const u = url || DEFAULT_SB.url;
  const k = key || DEFAULT_SB.key;
  if (!u || !k) return null;
  if (!globalThis.supabase || typeof globalThis.supabase.createClient !== "function") return null;
  if (sharedClient && sharedClientUrl === u && sharedClientKey === k) return sharedClient;
  try {
    sharedClient = globalThis.supabase.createClient(u, k, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    sharedClientUrl = u;
    sharedClientKey = k;
  } catch (e) {
    console.warn("supabase client", e);
    sharedClient = null;
  }
  return sharedClient;
}

export function isAuthAvailable() {
  return Boolean(getSupabaseClient());
}

// 비밀번호 재설정·이메일 확인 링크가 돌아올 주소(지금 열려 있는 앱 주소)
export function authRedirectUrl() {
  try {
    return location.origin + location.pathname;
  } catch (e) {
    return undefined;
  }
}

/* =====================================================================
   입력 검사 — 화면에서 바로 알려 주기 위한 순수 함수
   ===================================================================== */
export function isValidEmail(value) {
  const v = String(value || "").trim();
  if (!v || v.length > 254) return false;
  if (/\s/.test(v)) return false;
  return /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(v);
}

export function passwordProblem(value, mode = "signup") {
  const v = String(value || "");
  if (!v) return "비밀번호를 입력해 주세요.";
  if (/\s/.test(v)) return "비밀번호에는 공백을 쓸 수 없어요.";
  if (v.length < AUTH_MIN_PASSWORD) return `비밀번호는 ${AUTH_MIN_PASSWORD}자 이상으로 정해 주세요.`;
  if (v.length > 72) return "비밀번호가 너무 길어요(72자 이하).";
  if (mode === "signup" && /^(.)\1+$/.test(v)) return "같은 글자만으로는 정할 수 없어요.";
  return null;
}

/* =====================================================================
   오류 메시지 — Supabase 원문 대신 사용자가 읽을 수 있는 한국어
   ===================================================================== */
export function authErrorText(err) {
  if (!err) return "";
  const raw = String((err && (err.message || err.error_description || err.msg)) || err || "");
  const low = raw.toLowerCase();
  const code = String((err && (err.code || err.error_code)) || "");

  if (!raw) return "알 수 없는 문제가 생겼어요. 잠시 후 다시 시도해 주세요.";
  if (low.includes("failed to fetch") || low.includes("networkerror") || low.includes("network request failed") || low.includes("load failed")) {
    return "서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.";
  }
  if (low.includes("invalid login credentials") || code === "invalid_credentials") {
    return "이메일 또는 비밀번호가 올바르지 않아요.";
  }
  if (low.includes("email not confirmed")) {
    return "이메일 확인이 아직 안 됐어요. 받은 메일의 확인 링크를 눌러 주세요.";
  }
  if (low.includes("user already registered") || code === "user_already_exists") {
    return "이미 가입된 이메일이에요. 로그인하거나 비밀번호를 재설정해 주세요.";
  }
  if (low.includes("password should be at least")) {
    return `비밀번호는 ${AUTH_MIN_PASSWORD}자 이상으로 정해 주세요.`;
  }
  if (low.includes("unable to validate email") || low.includes("invalid email") || code === "email_address_invalid") {
    return "이메일 주소 형식이 올바르지 않아요.";
  }
  if (low.includes("email rate limit") || low.includes("rate limit") || code === "over_email_send_rate_limit" || String(err.status) === "429") {
    return "메일 발송 한도를 넘었어요. 잠시(1분~1시간) 뒤에 다시 시도해 주세요.";
  }
  if (low.includes("for security purposes")) {
    return "너무 자주 요청했어요. 잠시 뒤에 다시 시도해 주세요.";
  }
  if (low.includes("signups not allowed") || low.includes("signup is disabled")) {
    return "지금은 새 회원가입을 받지 않고 있어요.";
  }
  if (low.includes("same password")) {
    return "지금 쓰는 비밀번호와 다른 걸로 정해 주세요.";
  }
  if (low.includes("session") && low.includes("expired")) {
    return "로그인 시간이 만료됐어요. 다시 로그인해 주세요.";
  }
  return raw;
}

function fail(err) {
  return { ok: false, error: authErrorText(err), code: (err && (err.code || err.error_code)) || "", raw: err || null };
}

/* =====================================================================
   세션
   ===================================================================== */
export async function getSession() {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "지금은 서버에 연결할 수 없어요.", session: null, user: null };
  try {
    const { data, error } = await client.auth.getSession();
    if (error) return { ok: false, error: authErrorText(error), session: null, user: null };
    const session = (data && data.session) || null;
    return { ok: true, session, user: session ? session.user : null };
  } catch (e) {
    return { ok: false, error: authErrorText(e), session: null, user: null };
  }
}

export function displayNameOf(user) {
  if (!user) return "";
  const meta = user.user_metadata || {};
  return String(meta.display_name || meta.name || meta.nickname || "").trim();
}

export function emailOf(user) {
  return String((user && user.email) || "");
}

/* =====================================================================
   회원가입 · 로그인 · 로그아웃 · 비밀번호
   ===================================================================== */
export async function signUp(email, password, displayName) {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "지금은 서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요." };
  if (!isValidEmail(email)) return { ok: false, error: "이메일 주소 형식이 올바르지 않아요." };
  const pwErr = passwordProblem(password, "signup");
  if (pwErr) return { ok: false, error: pwErr };
  const name = String(displayName || "").trim().slice(0, 20);
  try {
    const { data, error } = await client.auth.signUp({
      email: String(email).trim(),
      password,
      options: {
        data: name ? { display_name: name } : {},
        emailRedirectTo: authRedirectUrl()
      }
    });
    if (error) return fail(error);
    return { ok: true, session: (data && data.session) || null, user: (data && data.user) || null, raw: data };
  } catch (e) {
    return fail(e);
  }
}

export async function signIn(email, password) {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "지금은 서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요." };
  if (!isValidEmail(email)) return { ok: false, error: "이메일 주소 형식이 올바르지 않아요." };
  if (!password) return { ok: false, error: "비밀번호를 입력해 주세요." };
  try {
    const { data, error } = await client.auth.signInWithPassword({ email: String(email).trim(), password });
    if (error) return fail(error);
    return { ok: true, session: (data && data.session) || null, user: (data && data.user) || null, raw: data };
  } catch (e) {
    return fail(e);
  }
}

export async function signOut() {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "지금은 서버에 연결할 수 없어요." };
  try {
    const { error } = await client.auth.signOut();
    if (error) return fail(error);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function sendPasswordReset(email) {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "지금은 서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요." };
  if (!isValidEmail(email)) return { ok: false, error: "이메일 주소 형식이 올바르지 않아요." };
  try {
    const { error } = await client.auth.resetPasswordForEmail(String(email).trim(), {
      redirectTo: authRedirectUrl()
    });
    if (error) return fail(error);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updatePassword(newPassword) {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "지금은 서버에 연결할 수 없어요." };
  const pwErr = passwordProblem(newPassword, "reset");
  if (pwErr) return { ok: false, error: pwErr };
  try {
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) return fail(error);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateDisplayName(displayName) {
  const client = getSupabaseClient();
  if (!client) return { ok: false, error: "지금은 서버에 연결할 수 없어요." };
  try {
    const { error } = await client.auth.updateUser({ data: { display_name: String(displayName || "").trim().slice(0, 20) } });
    if (error) return fail(error);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/* 로그인 상태 변화 구독 (로그인·로그아웃·토큰 갱신) */
export function onAuthChange(handler) {
  const client = getSupabaseClient();
  if (!client || typeof handler !== "function") return () => {};
  try {
    const { data } = client.auth.onAuthStateChange((event, session) => {
      try { handler(event, session); } catch (e) { console.warn("auth change", e); }
    });
    return (data && data.subscription && data.subscription.unsubscribe) ? () => data.subscription.unsubscribe() : () => {};
  } catch (e) {
    return () => {};
  }
}

/* 비밀번호 재설정 링크로 들어왔는지 (…#access_token=…&type=recovery 또는 ?code=…) */
export function isRecoveryLink(href) {
  const url = String(href || (typeof location !== "undefined" ? location.href : ""));
  if (!url) return false;
  if (/[#&?]type=recovery(?:&|$)/.test(url)) return true;
  if (/error_description=/.test(url)) return false;
  return /[?&]code=/.test(url) && /recovery|reset/.test(url);
}
