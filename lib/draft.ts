// 드래프트 연도별 결과 + 그 해 지명 선수들의 수상 합계 (기록 메뉴 "드래프트" 탭, /records/draft?year=2015) — 순수 함수만.
// 재료: 선수 색인의 draft {year, round, pick}(선수 마스터)·수상·우승 + 통산 합계(lib/data loadCareerTotals) → lib/data-history.
// 2026-10-16 사용자: "다시 뽑는다면" 순서는 없애고 그 해의 우승 횟수·챔프전 MVP 같은 수상 내용을 아이콘과 함께.
// 한계: 선수 색인은 KBL 정규시즌에 한 경기라도 뛴 선수만 있다 → 지명됐지만 못 뛴 선수는 목록에 없다.
import { AWARD_LABELS } from "./career";
import { overallGrade, type Grade } from "./metrics";
import type { AwardKey, DraftInfo, PlayerAward } from "./types";

export interface DraftPick {
  id: string;
  round: number | null;
  pick: number | null;
  games: number;
  points: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
}

/** 지명 표기: "1라운드 3순위" (없는 쪽은 뺀다, 둘 다 없으면 "순위 미상") */
export function pickLabel(round: number | null, pick: number | null): string {
  const parts: string[] = [];
  if (round) parts.push(`${round}라운드`);
  if (pick) parts.push(`${pick}순위`);
  return parts.length ? parts.join(" ") : "순위 미상";
}

/** 짧은 지명 표기: "1-3" (라운드-순위, 폰 목록 왼쪽 칸) */
export function pickShort(round: number | null, pick: number | null): string {
  return round && pick ? `${round}-${pick}` : "–";
}

/** 실제 지명 순: 라운드 → 순위 (없으면 뒤) → 같은 칸(한 해 드래프트가 두 번 열린 경우)은 그대로 */
export function draftOrder<T extends Pick<DraftPick, "round" | "pick">>(rows: readonly T[]): T[] {
  const big = (v: number | null) => v ?? 999;
  return [...rows].sort((a, b) => big(a.round) - big(b.round) || big(a.pick) - big(b.pick));
}

/** 경기당 값을 낼 때 더하는 경기 수 — 한두 경기 반짝한 선수가 위로 가지 않게 (우리 규칙) */
export const DRAFT_GRADE_PRIOR_GAMES = 10;
/**
 * 상 한 번에 더하는 점수 (기록 점수는 100점 만점, 2027-01-01 사용자: "상도 등급에 더해 주세요"). 우리 규칙.
 * 여러 번 받으면 시즌마다 더한다. 외국선수 MVP(국내 드래프트와 무관)·올스타전 MVP(이벤트)는 넣지 않는다.
 */
export const DRAFT_AWARD_POINTS: Partial<Record<AwardKey, number>> = {
  mvp: 10,
  finalsMvp: 6,
  best5: 4,
  defensive: 4,
  defense5: 3,
  rookie: 2,
  sixthMan: 2,
  mip: 2,
};

/** 받은 상 점수 합 (같은 시즌 같은 상은 한 번) */
export function draftAwardPoints(awards: readonly PlayerAward[] | null | undefined): number {
  const seen = new Set((awards ?? []).map((a) => `${a.key}:${a.seasonCode}`));
  return [...seen].reduce((s, k) => s + (DRAFT_AWARD_POINTS[k.split(":")[0] as AwardKey] ?? 0), 0);
}

/** 비교할 동기가 이보다 적으면 등급을 매기지 않는다 */
export const DRAFT_GRADE_MIN_CLASS = 5;

/** 우승 한 번에 더하는 점수 — 그 시즌 절반 이상 뛴 우승만(fullTitles) */
export const DRAFT_TITLE_POINTS = 3;
/** 드래프트 출신 전체를 한 줄로 세운 점수가 이 값 이상이면 "역대 반열" — 동기 1위가 아니어도 S (우리 규칙) */
export const DRAFT_LEGEND_SCORE = 75;

/** 그 시즌 최다 출전 선수의 절반 이상 뛴 우승 시즌 수 (거의 안 뛴 우승은 등급 점수에 넣지 않는다) */
export function fullTitles(
  championships: readonly number[] | null | undefined,
  seasons: readonly { seasonCode: number; games: number }[],
  maxGames: ReadonlyMap<number, number>,
): number {
  return [...new Set(championships ?? [])].filter((c) => {
    const games = seasons.filter((s) => s.seasonCode === c).reduce((n, s) => n + s.games, 0);
    return games > 0 && games >= (maxGames.get(c) ?? 0) / 2;
  }).length;
}

export type DraftScoreRow = Pick<DraftPick, "id" | "games" | "points" | "reb" | "ast" | "stl" | "blk"> & {
  awards?: readonly PlayerAward[] | null;
  /** fullTitles 로 센 우승 수 */
  titles?: number;
};

/**
 * 비교할 선수들(rows) 안에서의 점수:
 *   기록 합 = 통산 득점 + 리바운드 + 어시스트 + 스틸 + 블록
 *   점수 = 기록 합 ÷ 최고 × 50 + (기록 합 ÷ (경기 수 + 10)) ÷ 최고 × 50  → 쌓은 기록과 경기당 활약을 반반
 *          + 받은 상 점수(draftAwardPoints) + 우승 × DRAFT_TITLE_POINTS
 */
export function draftScores(rows: readonly DraftScoreRow[]): Map<string, number> {
  const base = rows.map((r) => {
    const total = r.points + r.reb + r.ast + r.stl + r.blk;
    return { id: r.id, total, rate: total / (r.games + DRAFT_GRADE_PRIOR_GAMES), bonus: draftAwardPoints(r.awards) + (r.titles ?? 0) * DRAFT_TITLE_POINTS };
  });
  const maxTotal = Math.max(0, ...base.map((b) => b.total));
  const maxRate = Math.max(0, ...base.map((b) => b.rate));
  if (maxTotal <= 0) return new Map();
  return new Map(base.map((b) => [b.id, (b.total / maxTotal) * 50 + (b.rate / maxRate) * 50 + b.bonus]));
}

/** 역대 반열 선수: 드래프트 출신 전체(rows)에서 점수가 DRAFT_LEGEND_SCORE 이상 */
export function draftLegends(rows: readonly DraftScoreRow[]): Set<string> {
  return new Set([...draftScores(rows)].filter(([, score]) => score >= DRAFT_LEGEND_SCORE).map(([id]) => id));
}

/**
 * 드래프트 동기끼리 비교한 등급 (2027-01-01 사용자: "루키간 비교해서 S부터"). KBL 공식 평가가 아니라 우리 규칙.
 *   등급 = 동기 안 점수(draftScores) 순위의 백분위에 종합 등급 컷(S 상위 5% … lib/metrics OVERALL_GRADE_CUTS), 점수가 같으면 같은 순위.
 *   동기 1위와 역대 반열(legends)은 늘 S — S 는 한 해에 여러 명일 수 있다.
 */
export function draftClassGrades(rows: readonly DraftScoreRow[], legends: ReadonlySet<string> = new Set()): Map<string, Grade> {
  const out = new Map<string, Grade>();
  if (rows.length < DRAFT_GRADE_MIN_CLASS) return out;
  const scores = draftScores(rows);
  for (const [id, score] of scores) {
    const above = [...scores.values()].filter((o) => o > score).length;
    const g = above === 0 || legends.has(id) ? "S" : overallGrade(((rows.length - above - 0.5) / rows.length) * 100);
    if (g !== "-") out.set(id, g);
  }
  return out;
}

export interface DraftHonorRow {
  key: AwardKey | "champion";
  label: string;
  /** 그 해 지명 선수들이 받은 횟수 합 (우승은 우승 시즌 수 합) */
  times: number;
  /** 받은 선수 (많이 받은 순 → 이름) */
  players: { id: string; nameKo: string; times: number }[];
}

/**
 * 그 해 드래프트 선수들의 수상 합계: 우승 → 정규리그 MVP → 챔프전 MVP → … (lib/career AWARD_LABELS 순서), 받은 것만.
 * 외국선수 MVP·올스타전 MVP 는 뺀다(드래프트 선수는 국내 선수, 올스타는 이벤트).
 */
export function draftClassHonors(
  entries: readonly { id: string; nameKo: string; awards?: readonly PlayerAward[] | null; championships?: readonly number[] | null }[],
): DraftHonorRow[] {
  const defs: { key: AwardKey | "champion"; label: string }[] = [
    { key: "champion", label: "우승" },
    ...AWARD_LABELS.filter((d) => d.key !== "foreignMvp" && d.key !== "allStarMvp").map((d) => ({ key: d.key, label: d.label })),
  ];
  const out: DraftHonorRow[] = [];
  for (const d of defs) {
    const players = entries
      .map((e) => ({
        id: e.id,
        nameKo: e.nameKo,
        times: d.key === "champion" ? new Set(e.championships ?? []).size : new Set((e.awards ?? []).filter((a) => a.key === d.key).map((a) => a.seasonCode)).size,
      }))
      .filter((p) => p.times > 0)
      .sort((a, b) => b.times - a.times || a.nameKo.localeCompare(b.nameKo, "ko"));
    if (players.length === 0) continue;
    out.push({ key: d.key, label: d.label, times: players.reduce((s, p) => s + p.times, 0), players });
  }
  return out;
}

/** 같은 라운드·순위가 둘 이상 있는가 (2012 처럼 한 해 드래프트가 두 번 열린 해) */
export function hasDuplicatePicks(rows: readonly Pick<DraftPick, "round" | "pick">[]): boolean {
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r.round || !r.pick) continue;
    const k = `${r.round}-${r.pick}`;
    if (seen.has(k)) return true;
    seen.add(k);
  }
  return false;
}

/** 드래프트 기록이 있는 연도 (최신 먼저) */
export function draftYears(entries: readonly { draft: DraftInfo | null }[]): number[] {
  return [...new Set(entries.flatMap((e) => (e.draft ? [e.draft.year] : [])))].sort((a, b) => b - a);
}

/** 주소 ?year= → 연도. 목록에 없으면 기본값(최신) */
export function draftYearFromParam(raw: string | null, years: readonly number[]): number | null {
  const n = raw ? Number(raw) : NaN;
  if (Number.isInteger(n) && years.includes(n)) return n;
  return years[0] ?? null;
}

/** 그 해 드래프트 화면 주소 (선수 머리말 "드래프트" 글자가 여기로) */
export const draftYearHref = (year: number) => `/records/draft?year=${year}`;

/** 연도별 데이터 파일 주소 (app/records/draft/[file]/route.ts) */
export const draftYearUrl = (year: number) => `/records/draft/${year}.json`;
