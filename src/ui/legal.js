// @module src/ui/legal.js
// 이용약관 · 개인정보처리방침 — 앱 안에서 바로 읽는 문서 모달
// (서비스명 · 시행일 · 인증/데이터 보관/Supabase · 카카오맵 이용 안내를 실제 구조에 맞춰 적는다)

export const LEGAL_SERVICE_NAME = "완벽한 여행을 위한";
export const LEGAL_VERSION = "1.0";
export const LEGAL_EFFECTIVE_DATE = "2026년 12월 15일";

/* 운영자 정보 — 게시 확정값 (2026-12-15 가연님 확정: 운영자명·문의 이메일) */
export const LEGAL_OPERATOR = {
  name: "가연",
  contact: "rkdus3670@naver.com"
};

const TERMS = [
  {
    h: "제1조 (목적)",
    p: [
      `이 약관은 ${LEGAL_SERVICE_NAME}(이하 "서비스")을 이용함에 있어 서비스 운영자(이하 "운영자")와 이용자 사이의 권리·의무 및 책임 사항을 정하는 것을 목적으로 합니다.`
    ]
  },
  {
    h: "제2조 (서비스의 내용)",
    p: [
      "서비스는 여행 준비를 돕는 웹 애플리케이션으로, 다음 기능을 제공합니다.",
      "① 여행 일정(일차별 장소·이동) 작성과 관리 ② 지도 기반 동선 확인(국내: 카카오맵, 해외: OpenStreetMap/Leaflet) ③ 경비 기록·정산 및 사람별 분담 계산 ④ 추천 루트·주변 장소 제안 ⑤ 동반인과 링크로 여행을 함께 편집 ⑥ 계정 로그인을 통한 여행 보관"
    ]
  },
  {
    h: "제3조 (계정)",
    p: [
      "① 이용자는 이메일 주소와 비밀번호로 계정을 만들 수 있습니다. 계정 정보의 관리 책임은 이용자에게 있습니다.",
      "② 만 14세 미만 아동은 서비스에 가입할 수 없습니다.",
      "③ 이용자는 언제든지 로그아웃하거나 계정 삭제를 요청할 수 있습니다. 계정을 삭제하면 계정에 저장된 여행 데이터가 함께 삭제됩니다."
    ]
  },
  {
    h: "제4조 (이용자의 의무)",
    p: [
      "이용자는 다음 행위를 하여서는 안 됩니다.",
      "① 타인의 개인정보를 동의 없이 입력하거나 공유하는 행위 ② 서비스의 정상 운영을 방해하는 행위 ③ 다른 이용자의 여행 데이터에 권한 없이 접근하는 행위 ④ 법령에서 금지하는 행위"
    ]
  },
  {
    h: "제5조 (이용자가 입력한 데이터)",
    p: [
      "① 여행 일정·경비·메모 등 이용자가 입력한 데이터의 권리는 이용자에게 있습니다.",
      "② 동반인과 공유한 여행은 초대 링크를 가진 사람과 계정으로 승인된 동반인이 함께 볼 수 있습니다. 공유 범위는 이용자가 직접 정합니다.",
      "③ 이용자가 입력한 데이터의 정확성은 이용자가 확인해야 하며, 운영자는 데이터를 임의로 수정하지 않습니다."
    ]
  },
  {
    h: "제6조 (외부 서비스의 이용)",
    p: [
      "서비스는 기능 제공을 위해 다음 외부 서비스를 이용합니다. 각 서비스의 장애·정책 변경에 따라 일부 기능이 일시적으로 동작하지 않을 수 있습니다.",
      "① Supabase — 회원 인증과 데이터 저장 ② 카카오(카카오맵·카카오 로컬·대중교통 경로) — 국내 지도·장소 검색·길찾기 ③ OpenStreetMap·Nominatim·Overpass — 해외 지도·장소 정보 ④ GitHub Pages — 서비스 호스팅 ⑤ jsDelivr·Google Fonts — 화면 구성 요소(글꼴·라이브러리)"
    ]
  },
  {
    h: "제7조 (서비스의 변경·중단)",
    p: [
      "① 운영자는 서비스의 내용을 개선하거나 변경할 수 있으며, 중요한 변경은 앱 안 공지로 미리 알립니다.",
      "② 운영자는 서비스 운영이 어려운 경우 서비스를 중단할 수 있으며, 이 경우 이용자가 저장한 여행 데이터를 내려받을 수 있도록 안내합니다."
    ]
  },
  {
    h: "제8조 (책임의 제한)",
    p: [
      "① 서비스가 보여 주는 영업시간·요금·이동 시간·날씨 등은 참고 정보이며, 실제와 다를 수 있습니다. 예약·결제 전에는 해당 업체의 공식 안내를 확인해 주세요.",
      "② 운영자는 이용자의 귀책 사유 없이 발생한 서비스 장애에 대해 고의·중과실이 없는 한 책임을 지지 않습니다."
    ]
  },
  {
    h: "제9조 (준거법 및 분쟁)",
    p: [
      "이 약관은 대한민국 법령에 따라 해석되며, 서비스 이용과 관련한 분쟁은 상호 협의로 해결합니다."
    ]
  },
  {
    h: "부칙",
    p: [
      `이 약관은 ${LEGAL_EFFECTIVE_DATE}부터 시행합니다. (버전 ${LEGAL_VERSION})`
    ]
  }
];

const PRIVACY = [
  {
    h: "1. 개인정보의 처리 목적",
    p: [
      `${LEGAL_SERVICE_NAME}(이하 "서비스")은 다음 목적을 위해 개인정보를 처리합니다. 처리한 개인정보는 아래 목적 이외의 용도로는 이용하지 않습니다.`,
      "① 회원 식별과 로그인 ② 여행 일정·경비 데이터의 보관과 기기 간 동기화 ③ 동반인과의 여행 공유 ④ 서비스 장애 대응과 문의 처리"
    ]
  },
  {
    h: "2. 처리하는 개인정보 항목",
    p: [
      "① 필수: 이메일 주소, 비밀번호(암호화되어 저장되며 운영자도 확인할 수 없습니다)",
      "② 이용자가 입력한 경우: 닉네임, 프로필 사진, 한 줄 소개·관심사, 여행 일정·장소·메모·경비 내역, 동반인 이름",
      "③ 자동으로 생성되는 정보: 로그인 시각, 접속 기기·브라우저 정보, 서비스 이용 기록",
      "④ 서비스는 주민등록번호·여권번호·카드번호 등 민감한 정보를 요구하지 않습니다. 여행 메모에 이런 정보를 적지 않도록 주의해 주세요."
    ]
  },
  {
    h: "3. 개인정보의 보유 및 이용 기간",
    p: [
      "① 회원 정보와 여행 데이터는 회원 탈퇴(계정 삭제 요청) 시 지체 없이 파기합니다.",
      "② 이용자가 기기에서 로그아웃하거나 앱을 삭제해도 서버에 저장된 데이터(계정에 저장한 여행)는 남아 있으며, 삭제가 필요하면 아래 문의처로 요청해 주세요.",
      "③ 접속 기록은 서비스 점검·장애 대응을 위해 최대 3개월 보관 후 파기합니다."
    ]
  },
  {
    h: "4. 개인정보 처리의 위탁 및 국외 이전",
    p: [
      "서비스는 아래와 같이 개인정보 처리 업무를 외부에 맡기고 있습니다. 위탁 계약 시 개인정보 보호 관련 법령 준수를 명시하고 있습니다.",
      "① Supabase Inc. — 회원 인증, 데이터베이스 보관 (서비스 운영에 필요한 범위의 이메일·여행 데이터)",
      "② GitHub, Inc. — 웹 서비스 호스팅 (접속 기록)",
      "③ 카카오 주식회사 및 OpenStreetMap 재단 — 지도·장소 검색 (검색한 장소명·좌표)",
      "④ jsDelivr, Google — 화면 구성 요소(글꼴·라이브러리) 제공 (접속 IP 등 통신에 필요한 정보)",
      "데이터가 저장되는 서버 위치는 위탁 업체의 정책에 따르며, 국외에 위치할 수 있습니다."
    ]
  },
  {
    h: "5. 이용자의 권리",
    p: [
      "① 이용자는 언제든지 자신의 개인정보를 조회·수정하거나 처리 정지를 요청할 수 있습니다.",
      "② 마이페이지에서 닉네임·소개·사진을 직접 수정할 수 있고, 계정 화면에서 로그아웃할 수 있습니다. 계정과 저장된 여행의 삭제는 아래 문의처로 요청해 주시면 확인 후 지체 없이 처리합니다.",
      "③ 계정 삭제를 요청하면 계정에 저장된 여행 데이터가 함께 삭제됩니다. 삭제된 데이터는 복구되지 않습니다."
    ]
  },
  {
    h: "6. 쿠키 및 기기 저장소",
    p: [
      "서비스는 로그인 상태 유지와 화면 설정(테마 색·보기 모드)을 위해 브라우저의 로컬 저장소(localStorage)를 사용합니다. 이 정보는 서버로 임의 전송되지 않으며, 브라우저 설정에서 삭제할 수 있습니다.",
      "앱을 홈 화면에 추가해 쓰는 경우(PWA), 오프라인에서도 열리도록 화면 파일이 기기에 캐시됩니다."
    ]
  },
  {
    h: "7. 개인정보의 안전성 확보 조치",
    p: [
      "① 모든 통신은 HTTPS로 암호화합니다.",
      "② 비밀번호는 단방향 암호화되어 저장되며 운영자도 원문을 알 수 없습니다.",
      "③ 데이터베이스에는 행 수준 보안(RLS)을 적용해, 본인 소유 여행과 승인된 동반인 여행만 조회되도록 제한합니다.",
      "④ 공유 링크를 아는 사람은 해당 여행을 볼 수 있으므로, 링크를 공개된 곳에 올리지 않도록 주의해 주세요."
    ]
  },
  {
    h: "8. 개인정보 보호 문의",
    p: [
      `개인정보 처리에 관한 문의·불만·권리 행사(열람·정정·삭제 요청 포함)는 아래로 연락해 주세요.`,
      `· 운영자: ${LEGAL_OPERATOR.name}`,
      `· 이메일: ${LEGAL_OPERATOR.contact}`
    ]
  },
  {
    h: "9. 고지의 의무",
    p: [
      `이 방침의 내용이 바뀌면 시행 7일 전(이용자에게 불리한 변경은 30일 전)에 앱 안에서 알립니다.`,
      `· 시행일: ${LEGAL_EFFECTIVE_DATE} (버전 ${LEGAL_VERSION})`
    ]
  }
];

function docHtml(kind) {
  const isPrivacy = kind === "privacy";
  const sections = isPrivacy ? PRIVACY : TERMS;
  const title = isPrivacy ? "개인정보처리방침" : "이용약관";
  return `
    <div style="font-size:15px;font-weight:800;margin-bottom:2px;">${title}</div>
    <div style="font-size:11px;color:var(--muted);margin-bottom:12px;">${LEGAL_SERVICE_NAME} · 시행일 ${LEGAL_EFFECTIVE_DATE} · 버전 ${LEGAL_VERSION}</div>
    ${sections.map((s) => `
      <div style="margin-bottom:12px;">
        <div style="font-size:12.5px;font-weight:800;color:var(--ocean-dark);margin-bottom:4px;">${s.h}</div>
        ${s.p.map((line) => `<div style="font-size:11.5px;line-height:1.65;color:var(--text);margin-bottom:3px;">${line}</div>`).join("")}
      </div>`).join("")}
    <div style="font-size:10.5px;color:var(--faint);line-height:1.5;margin-top:14px;padding-top:10px;border-top:1px dashed var(--border);">
      본 문서는 ${LEGAL_SERVICE_NAME} 서비스의 ${title} 문서이며 ${LEGAL_EFFECTIVE_DATE}부터 시행됩니다.
      운영자 ${LEGAL_OPERATOR.name} · 문의 ${LEGAL_OPERATOR.contact}
    </div>`;
}

export function renderTermsBody() {
  return docHtml("terms");
}

export function renderPrivacyBody() {
  return docHtml("privacy");
}

export function openLegalDoc(kind) {
  const isPrivacy = kind === "privacy";
  const modal = document.getElementById(isPrivacy ? "privacy-modal" : "terms-modal");
  const body = document.getElementById(isPrivacy ? "privacy-body" : "terms-body");
  if (!modal) return;
  if (body) body.innerHTML = docHtml(isPrivacy ? "privacy" : "terms");
  modal.classList.add("open");
}

export function openTermsModal() {
  openLegalDoc("terms");
}

export function closeTermsModal() {
  document.getElementById("terms-modal")?.classList.remove("open");
}

export function openPrivacyModal() {
  openLegalDoc("privacy");
}

export function closePrivacyModal() {
  document.getElementById("privacy-modal")?.classList.remove("open");
}

/* 약관·개인정보 안내가 필요한 곳에서 쓰는 짧은 문구 */
export function legalFooterNote() {
  return `${LEGAL_SERVICE_NAME} · 이용약관 및 개인정보처리방침 적용 (${LEGAL_EFFECTIVE_DATE} 시행)`;
}
