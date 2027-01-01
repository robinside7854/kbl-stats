// 검색 엔진 안내 (2026-10-27 GA4 검토: 구글 유입 42세션뿐, sitemap·robots 가 없었다) — 순수 함수만.
// sitemap.xml = "우리 사이트에 이런 주소들이 있다" 목록, robots.txt = 검색 로봇이 들어오면 안 되는 곳.
// 재료(선수 번호·팀·시즌·글 목록)는 app/sitemap.ts 가 lib/data 에서 읽어 넘긴다.
import type { MetadataRoute } from "next";

/** 검색에 나올 필요가 없는 개인·관리 화면 (페이지에도 noindex 가 있다) — robots 에서 막는다 */
export const PRIVATE_PATHS = ["/api/", "/me", "/admin", "/notifications", "/favorites"] as const;

/** 늘 있는 화면 (주소, 우선순위) — 메뉴·기록 탭 */
const FIXED_PAGES: [string, number][] = [
  ["/", 1],
  ["/players", 0.9],
  ["/teams", 0.8],
  ["/legends", 0.8],
  ["/records", 0.8],
  ["/records/game", 0.7],
  ["/records/season", 0.7],
  ["/records/awards", 0.7],
  ["/records/race", 0.7],
  ["/records/clutch", 0.6],
  ["/records/draft", 0.6],
  ["/records/foreign", 0.5],
  ["/records/teams", 0.5],
  ["/records/profile", 0.5],
  ["/game", 0.8],
  ["/compare", 0.5],
  ["/glossary", 0.4],
  ["/updates", 0.4],
  ["/privacy", 0.1],
];

export interface SitemapInput {
  /** 사이트 절대 주소 (site.json siteUrl, 끝 / 없이) */
  siteUrl: string;
  playerNos: string[];
  teamCodes: string[];
  /** 선수가 있는 시즌 코드 */
  seasonCodes: number[];
  /** 진행 중 시즌 (매일 바뀌는 쪽) */
  ongoingSeason: number | null;
  updateSlugs: string[];
  /** 기록이 들어온 마지막 날 "2026-10-26" — 매일 바뀌는 화면의 고친 날 */
  asOf: string | null;
}

export function buildSitemap(input: SitemapInput): MetadataRoute.Sitemap {
  const base = input.siteUrl.replace(/\/+$/, "");
  const fresh = input.asOf ? new Date(`${input.asOf}T00:00:00+09:00`) : undefined;
  const entry = (path: string, priority: number, changing: boolean): MetadataRoute.Sitemap[number] => ({
    url: `${base}${path}`,
    ...(changing && fresh ? { lastModified: fresh } : {}),
    changeFrequency: changing ? "daily" : "monthly",
    priority,
  });
  const fixed = FIXED_PAGES.map(([path, p]) => entry(path, p, p >= 0.7));
  const seasons = input.seasonCodes.flatMap((code) => {
    const now = code === input.ongoingSeason;
    return [entry(`/season/${code}/leaders`, now ? 0.8 : 0.5, now), entry(`/season/${code}/schedule`, now ? 0.7 : 0.3, now)];
  });
  const teams = input.teamCodes.map((code) => entry(`/team/${encodeURIComponent(code)}`, 0.7, true));
  // 선수는 은퇴 선수까지 전부 — 옛 선수 이름으로 검색해 들어오는 길이 가장 크다
  const players = input.playerNos.map((no) => entry(`/player/${encodeURIComponent(no)}`, 0.6, false));
  const posts = input.updateSlugs.map((slug) => entry(`/updates/${encodeURIComponent(slug)}`, 0.2, false));
  return [...fixed, ...seasons, ...teams, ...players, ...posts];
}

export function buildRobots(siteUrl: string): MetadataRoute.Robots {
  const base = siteUrl.replace(/\/+$/, "");
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}

/** 검색 관리 도구 소유 확인 값 (site.json searchVerification) → layout metadata.verification. 빈 값은 넣지 않는다 */
export function verificationMeta(v: { google?: string; naver?: string } | undefined): { google?: string; other?: Record<string, string> } | undefined {
  const google = v?.google?.trim();
  const naver = v?.naver?.trim();
  if (!google && !naver) return undefined;
  return { ...(google ? { google } : {}), ...(naver ? { other: { "naver-site-verification": naver } } : {}) };
}

// ── 검색어에 맞춘 제목 (2027-01-01 GA4 검토: 검색 유입이 선수 페이지·홈뿐, 네이버 47세션) ──
// 사람들이 검색창에 치는 말("허훈 기록", "KBL 득점 순위", "KBL 일정")이 제목 앞쪽에 오게 한다.

/** 검색 제목용 시즌 표기: "2026-2027" → "2026-27", "1997" → "1997" */
export function seasonSearchLabel(seasonLabel: string): string {
  const m = /^(\d{4})\s*[-~]\s*(\d{4})$/.exec(seasonLabel.trim());
  return m ? `${m[1]}-${m[2].slice(2)}` : seasonLabel.trim();
}

/** 선수 페이지 제목: "허훈 기록 · 통산·시즌별 스탯 | KBL" */
export function playerSeoTitle(nameKo: string): string {
  return `${nameKo} 기록 · 통산·시즌별 스탯 | KBL`;
}

export interface LlmsInput {
  siteUrl: string;
  siteName: string;
  /** 진행 중(최신) 시즌 코드와 표기 */
  seasonCode: number | null;
  seasonLabel: string | null;
  playerCount: number;
}

/** /llms.txt — AI 검색(ChatGPT 등)이 읽는 사이트 안내. 형식은 llmstxt.org 제안(제목·요약·링크 목록) */
export function buildLlmsTxt(input: LlmsInput): string {
  const base = input.siteUrl.replace(/\/+$/, "");
  const link = (path: string, title: string, note: string) => `- [${title}](${base}${path}): ${note}`;
  const season = input.seasonCode !== null && input.seasonLabel
    ? [
        "",
        `## 이번 시즌 (${seasonSearchLabel(input.seasonLabel)})`,
        link("/teams", "팀 순위", "승패·승차·연승·플레이오프 확률(우리 추정)"),
        link(`/season/${input.seasonCode}/leaders`, "선수 순위", "득점·리바운드·어시스트·스틸·블록·3점 등 부문별 순위"),
        link(`/season/${input.seasonCode}/schedule`, "경기 일정·결과", "날짜별 경기 결과와 박스스코어"),
        link("/records/race", "시상 레이스", "MVP·기량 발전상 후보(우리 기준)"),
      ]
    : [];
  return [
    `# ${input.siteName}`,
    "",
    `> KBL(한국 프로농구) 기록 팬 사이트. 1997년 원년부터 지금까지 정규시즌 선수 ${input.playerCount.toLocaleString("ko-KR")}명의 시즌별·통산 기록, 팀 순위, 경기 결과, 역대 기록과 수상을 정리한다. 기록 출처는 KBL 공식 홈페이지이고 비영리 팬 프로젝트다.`,
    "",
    "숫자는 매일 경기 뒤 한 번 갱신된다. 종합 등급·플레이오프 확률·시상 레이스처럼 '우리 기준'이라고 적힌 값은 KBL 공식 기록이 아니다.",
    ...season,
    "",
    "## 선수",
    link("/players", "선수 찾기", "이름 검색, 시즌·포지션·팀별 선수 목록"),
    `- 선수 한 명의 기록: ${base}/player/{선수번호} (시즌별 기록표, 통산 기록, 커리어 하이, 슛 차트, 수상 경력)`,
    "",
    "## 역대 기록",
    link("/legends", "레전드 한눈에", "통산 기록 1위, 한 경기 최다, 최다 우승·MVP"),
    link("/records", "통산 순위", "통산 득점·리바운드·어시스트·스틸·블록·3점 순위"),
    link("/records/game", "한 경기 최다", "한 경기 최다 득점 등 부문별 기록"),
    link("/records/season", "한 시즌 최다", "한 시즌 최다 기록(합계·경기당)"),
    link("/records/awards", "역대 수상", "시즌별 MVP·베스트5·신인상, 선수별 수상 횟수"),
    link("/records/draft", "드래프트", "연도별 신인 드래프트 지명 선수"),
    link("/records/foreign", "외국 선수 명예의 전당", "KBL 에서 오래, 잘 뛴 외국 선수"),
    link("/records/clutch", "클러치·위닝샷", "위닝샷·버저비터·클러치 득점 순위"),
    "",
    "## 그 밖에",
    link("/glossary", "용어 풀이", "PER·TS%·USG% 같은 지표와 등급 기준"),
    link("/game", "54-0", "역대 선수 5명으로 54전 전승에 도전하는 게임"),
    "",
  ].join("\n");
}

// ── 구조화 데이터 (2027-01-01 검색 노출 2차) ──
// 검색 엔진에 "이 화면은 이 선수/이 팀" 이라고 알려 주는 표시(schema.org). 글자로만 그리는 마이크로데이터 방식 —
// JSON-LD 는 dangerouslySetInnerHTML 이 있어야 해서 쓰지 않는다(CLAUDE.md 보안 설정). 화면은 app/components/StructuredData.
// 화면에 실제로 보이는 사실만 넣는다.

export interface SchemaNode {
  type: string;
  props: Record<string, string | number | SchemaNode | SchemaNode[] | null | undefined>;
}

/** 검색 결과의 경로 줄: 홈 › 선수 › 허훈 */
export function breadcrumbNode(siteUrl: string, trail: readonly { name: string; path: string }[]): SchemaNode {
  const base = siteUrl.replace(/\/+$/, "");
  return {
    type: "BreadcrumbList",
    props: {
      itemListElement: trail.map((t, i) => ({ type: "ListItem", props: { position: i + 1, name: t.name, item: `${base}${t.path}` } })),
    },
  };
}

/** 사이트 이름 (홈에만 — 구글이 검색 결과에 보여 주는 사이트 이름) */
export function websiteNode(siteUrl: string): SchemaNode {
  return { type: "WebSite", props: { name: "KBL Stats Reference", alternateName: "KBL 스탯", url: `${siteUrl.replace(/\/+$/, "")}/` } };
}

export function playerNode(siteUrl: string, p: {
  id: string; nameKo: string; nameEn: string; birthday?: string | null; country?: string | null; school?: string | null;
  heightCm?: number | null; weightKg?: number | null; image: string; teamName: string | null; teamCode: string | null;
}): SchemaNode {
  const base = siteUrl.replace(/\/+$/, "");
  return {
    type: "Person",
    props: {
      name: p.nameKo,
      alternateName: p.nameEn || null,
      url: `${base}/player/${encodeURIComponent(p.id)}`,
      image: `${base}${p.image}`,
      jobTitle: "농구 선수",
      birthDate: p.birthday,
      nationality: p.country,
      height: p.heightCm ? `${p.heightCm} cm` : null,
      weight: p.weightKg ? `${p.weightKg} kg` : null,
      alumniOf: p.school ? { type: "EducationalOrganization", props: { name: p.school } } : null,
      memberOf: p.teamName && p.teamCode ? { type: "SportsTeam", props: { name: p.teamName, sport: "농구", url: `${base}/team/${encodeURIComponent(p.teamCode)}` } } : null,
    },
  };
}

export function teamNode(siteUrl: string, t: { code: string; name: string }): SchemaNode {
  return {
    type: "SportsTeam",
    props: {
      name: t.name,
      sport: "농구",
      url: `${siteUrl.replace(/\/+$/, "")}/team/${encodeURIComponent(t.code)}`,
      memberOf: { type: "SportsOrganization", props: { name: "KBL", alternateName: "한국농구연맹" } },
    },
  };
}
