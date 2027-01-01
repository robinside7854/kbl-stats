// 화면 첫 문장 (2027-01-01 검색 노출 2차): 검색이나 AI 답변으로 들어온 사람이 묻는 것("KBL 득점 1위 누구")에 바로 답하는 한두 문장.
// 순수 함수만. 재료는 각 page.tsx 가 화면과 같은 값으로 넘긴다(문장과 아래 표가 다르지 않게).
import { gameDayLabel } from "./games";
import { hasBatchim, josaEunNeun } from "./race";

export interface LeadRow {
  rank: number;
  name: string;
  /** "13,231점" 처럼 단위까지 */
  value: string;
}

/** 값 글자에 맞춘 끝말: "…점" → "이에요", "…패"·"…개" → "예요" */
const ending = (value: string) => (hasBatchim(value) ? "이에요" : "예요");

/** 공동 순위면 이름을 · 로 잇는다. 그 순위가 없으면 null */
function atRank(rows: readonly LeadRow[], rank: number): { names: string; value: string } | null {
  const hit = rows.filter((r) => r.rank === rank);
  return hit.length ? { names: hit.map((r) => r.name).join("·"), value: hit[0].value } : null;
}

/** "{what} 1위는 서장훈(13,231점)이에요. 2위 A(…), 3위 B(…)." */
export function topThreeLead(what: string, rows: readonly LeadRow[]): string | null {
  const first = atRank(rows, 1);
  if (!first) return null;
  const rest = [2, 3].flatMap((n) => {
    const r = atRank(rows, n);
    return r ? [`${n}위 ${r.names}(${r.value})`] : [];
  });
  return `${what} 1위는 ${first.names}(${first.value})${rest.length ? `, ${rest.join(", ")}` : ""}${ending(first.value)}.`;
}

/** 부문마다 1위: "2026-27 KBL 득점 1위는 A(25.1점), 리바운드 1위는 B(…)이에요." */
export function leadersLead(season: string, cats: readonly { label: string; rows: readonly LeadRow[] }[]): string | null {
  let lastValue = "";
  const parts = cats.flatMap((c) => {
    const r = atRank(c.rows, 1);
    if (r) lastValue = r.value;
    return r ? [`${c.label} 1위는 ${r.names}(${r.value})`] : [];
  });
  return parts.length ? `${season} KBL ${parts.join(", ")}${ending(lastValue)}.` : null;
}

/** 최고 기록 하나: "KBL 한 경기 최다 득점은 우지원의 70점이에요 (sub)." */
export function singleBestLead(what: string, rows: readonly (LeadRow & { sub: string })[]): string | null {
  const first = rows.find((r) => r.rank === 1);
  return first ? `${what}${josaEunNeun(what)} ${first.name}의 ${first.value}${ending(first.value)} (${first.sub}).` : null;
}

/** 팀 순위: "2026-27 KBL 1위는 삼성(20승 5패), 2위 …이에요." */
export function standingsLead(season: string, rows: readonly { rank: number; name: string; wins: number; losses: number }[]): string | null {
  return topThreeLead(`${season} KBL 팀 순위`, rows.map((r) => ({ rank: r.rank, name: r.name, value: `${r.wins}승 ${r.losses}패` })));
}

export interface LeadGame {
  home: string;
  away: string;
  homeScore: number | null;
  awayScore: number | null;
  ended: boolean;
}

/** 일정: 최근 경기일 결과 + 다음 경기일 대진. 지난 시즌은 next 가 없어 마지막 경기일 결과만 */
export function scheduleLead(
  latest: { date: string; games: readonly LeadGame[] } | null,
  next: { date: string; games: readonly LeadGame[] } | null,
): string | null {
  const out: string[] = [];
  const results = latest?.games.filter((g) => g.ended && g.homeScore !== null && g.awayScore !== null) ?? [];
  if (latest && results.length) {
    out.push(`${gameDayLabel(latest.date)} 결과: ${results.map((g) => `${g.home} ${g.homeScore}-${g.awayScore} ${g.away}`).join(", ")}.`);
  }
  if (next?.games.length) out.push(`다음 경기: ${gameDayLabel(next.date)} ${next.games.map((g) => `${g.home}-${g.away}`).join(", ")}.`);
  return out.length ? out.join(" ") : null;
}

/** 수상: "25-26 시즌 국내선수 MVP 이정현(소노), 외국선수 MVP …, 챔피언은 KCC." */
export function awardsLead(season: string, items: readonly { label: string; winners: readonly { name: string; team: string }[] }[], champion: string | null): string | null {
  const parts = items.filter((i) => i.winners.length).map((i) => `${i.label} ${i.winners.map((w) => `${w.name}(${w.team})`).join("·")}`);
  if (champion) parts.push(`챔피언 ${champion}`);
  return parts.length ? `${season} KBL 수상: ${parts.join(", ")}.` : null;
}

/** 드래프트: "2025 KBL 신인 드래프트 1순위는 문유현, 2순위 A, 3순위 B입니다." */
export function draftLead(year: number, players: readonly { nameKo: string; round: number | null; pick: number | null }[]): string | null {
  const at = (n: number) => players.filter((p) => p.round === 1 && p.pick === n).map((p) => p.nameKo);
  const first = at(1);
  if (!first.length) return null;
  const rest = [2, 3].flatMap((n) => (at(n).length ? [`${n}순위는 ${at(n).join("·")}`] : []));
  return `${year}년 KBL 신인 드래프트 1순위는 ${first.join("·")}${rest.length ? `, ${rest.join(", ")}` : ""}${ending([first, at(2), at(3)].filter((x) => x.length).at(-1)!.at(-1)!)}.`;
}
