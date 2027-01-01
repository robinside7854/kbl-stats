// 공식 이미지(선수 사진·팀 로고) 스위치와 대체 디자인용 글자 규칙.
// 이미지 주소 자체는 scripts/image-urls.ts 가 만들어 processed JSON에 넣는다 (원칙 1). 저장용 중계 주소만 site.json imageProxy 기준으로 바꾼다.
import site from "../data/codes/site.json";

/**
 * 이미지 저장용 중계 주소 (2026-10-28): 공식 사진·로고 주소를 우리 사이트 주소(/img-proxy/…)로 바꾼다.
 * KBL 서버에 CORS 헤더가 없어 원래 주소로는 저장 이미지(캔버스)에 그릴 수 없다. 중계할 수 없는 주소면 null.
 * 기준 값은 data/codes/site.json imageProxy 한 곳 (원칙 1: 화면에 KBL 주소를 쓰지 않는다)
 */
export function proxiedImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const { origin, path, allow } = site.imageProxy;
  if (!url.startsWith(`${origin}/`)) return null;
  const rest = url.slice(origin.length);
  return allow.some((a) => rest.startsWith(a)) ? `${path}${rest}` : null;
}

/** 중계 경로(…/img-proxy 뒤)가 허용된 원래 경로인지 — app/img-proxy 가 쓴다. 상위 폴더 이동(..)은 막는다 */
export function proxySourceUrl(rest: string): string | null {
  const { origin, allow } = site.imageProxy;
  if (!rest.startsWith("/") || rest.includes("..") || !allow.some((a) => rest.startsWith(a))) return null;
  return `${origin}${rest}`;
}

/**
 * 공식 사진·로고를 보여줄지 여부 (PLAN.md §5-2 ④ 끄기 스위치).
 * 환경변수 NEXT_PUBLIC_OFFICIAL_IMAGES 가 "off" 면 끈다. 기본값(미설정)은 켜짐.
 * NEXT_PUBLIC_ 값은 빌드 시점에 코드에 박히므로, 바꾼 뒤에는 재배포해야 반영된다.
 * ⚠️ Next.js가 치환할 수 있도록 process.env.NEXT_PUBLIC_OFFICIAL_IMAGES 를 그대로 적어야 한다(구조 분해 금지).
 */
export function officialImagesEnabled(): boolean {
  return (process.env.NEXT_PUBLIC_OFFICIAL_IMAGES ?? "").trim().toLowerCase() !== "off";
}

/** 선수 대체 디자인 글자: 한글이면 첫 글자(성), 영문 등이면 첫 글자 대문자 */
export function nameInitial(nameKo: string): string {
  const s = nameKo.trim();
  if (!s) return "?";
  return [...s][0].toUpperCase();
}

/**
 * 팀 대체 디자인 글자(최대 3글자).
 * 약칭이 여러 단어의 영문(예: "HYUNDAI MOBIS", "JUNG KWAN JANG")이면 단어 머리글자, 아니면 앞 3글자.
 */
export function teamMark(shortName: string): string {
  const s = shortName.trim();
  if (!s) return "?";
  const words = s.split(/\s+/);
  if (words.length > 1) return words.map((w) => [...w][0]).join("").slice(0, 3).toUpperCase();
  return [...s].slice(0, 3).join("");
}

/**
 * 표·목록에 쓰는 팀 약칭. 옛 시즌 약칭은 영문 대문자라 길다(예: "DAEWOO SECURITIES").
 * maxLength(기본 9) 글자 이하면 그대로, 넘으면 teamMark 와 같은 규칙(여러 단어면 머리글자)으로 줄인다.
 * 예: "SK" → "SK", "TG SAMBO" → "TG SAMBO", "HYUNDAI MOBIS" → "HM", "DAEWOO SECURITIES" → "DS".
 */
export function teamShortLabel(shortName: string, maxLength = 9): string {
  const s = shortName.trim();
  if ([...s].length <= maxLength) return s;
  return teamMark(s);
}

/** 띄어쓰기 없이 8글자가 넘는 이름("드미트리우스알렉산더") — 큰 제목에서 낱말 중간이 끊기지 않게 작게 쓴다 */
export function longWord(nameKo: string): boolean {
  return nameKo.split(" ").some((w) => [...w].length > 8);
}

/** 이름 글자 크기: 8글자(칸 띄기 포함)부터 한 단계 작게 — "자니 오브라이언트"가 좁은 칸에서 잘리지 않게 (2027-01-01) */
export function nameSize(nameKo: string): string {
  return [...nameKo].length >= 8 ? "text-sub tracking-tight" : "text-body";
}

/** 아주 좁은 칸(경기 띠·폰 순위표)의 팀 이름. 팬들이 흔히 쓰는 짧은 이름이 있는 두 팀만 */
const TIGHT_TEAM: Record<string, string> = { 한국가스공사: "가스공사", 현대모비스: "모비스" };
export function teamTightLabel(shortName: string): string {
  return TIGHT_TEAM[shortName] ?? teamShortLabel(shortName);
}
/** "25-26 한국가스공사"처럼 다른 글자와 함께 있는 팀 이름도 짧게 */
export function teamTightWords(text: string): string {
  return text.split(" ").map((w) => TIGHT_TEAM[w] ?? w).join(" ");
}

/**
 * 두 hex 색을 섞는다 (sRGB 선형 보간, t=0 이면 a, t=1 이면 b). 3·6자리 hex 지원, 잘못된 값이면 a 그대로.
 * 플레이어 카드 상단 그라데이션(팀 primary → 어두운 색)에 쓴다. CSS color-mix 대신 hex 로 만들어
 * 이미지 저장(html-to-image) 결과가 브라우저마다 달라지지 않게 한다.
 */
export function mixHex(a: string, b: string, t: number): string {
  const parse = (h: string): number[] | null => {
    let s = h.trim().replace(/^#/, "");
    if (s.length === 3) s = [...s].map((c) => c + c).join("");
    if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
    return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
  };
  const ca = parse(a);
  const cb = parse(b);
  if (!ca || !cb) return a;
  const k = Math.min(1, Math.max(0, t));
  return "#" + ca.map((v, i) => Math.round(v + (cb[i] - v) * k).toString(16).padStart(2, "0")).join("");
}
