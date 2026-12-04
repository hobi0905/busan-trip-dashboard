// @module src/utils/crypto.js
// SHA-256 유틸
// index.html 한 파일에 있던 코드를 기능 단위로 나눈 모듈입니다. 동작은 그대로입니다.



export async function sha256(str) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}