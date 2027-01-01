// 54-0 하던 게임 이어 하기 (2027-01-01) — 순수 함수만. 저장·불러오기는 app/components/GameView (sessionStorage = 이 탭을 닫기 전까지만).
// 나온 슬롯과 다시 돌리기 남은 횟수도 같이 저장한다: 새로고침해도 같은 슬롯이라 마음에 드는 팀이 나올 때까지 다시 여는 꼼수가 안 된다.
import {
  canPick, emptyLineup, encodeLineupParam, foreignCount, GAME_FOREIGN_MAX, GAME_SLOTS, isLineupFull, slotGroupsFor, spinCandidates, teamOfCandidate, teamsOf,
  type GameCandidate, type GamePool, type Lineup, type Spin,
} from "./game";

export const GAME_PROGRESS_KEY = "kbl-stats:game-progress:v1";

/** 방금 뽑은 선수 취소용: 어느 칸에 넣었고 그때 나온 슬롯이 무엇이었나 */
export interface LastPick {
  slot: number;
  spin: Spin;
}

export interface GameProgress {
  lineup: Lineup;
  /** 나와 있는(아직 안 고른) 슬롯 */
  spin: Spin | null;
  teamSkip: boolean;
  eraSkip: boolean;
  last: LastPick | null;
}

/** 저장할 글자. 아직 아무것도 안 했으면 null (저장할 것이 없음) */
export function encodeProgress(p: GameProgress): string | null {
  if (!p.spin && p.lineup.every((c) => c === null)) return null;
  return JSON.stringify({ picks: encodeLineupParam(p.lineup), spin: p.spin, teamSkip: p.teamSkip, eraSkip: p.eraSkip, last: p.last });
}

function parseSpin(pool: GamePool, raw: unknown): Spin | null {
  if (!raw || typeof raw !== "object") return null;
  const { era, teamCodes } = raw as Record<string, unknown>;
  if (typeof era !== "number" || !Array.isArray(teamCodes) || teamCodes.length === 0) return null;
  const s: Spin = { era, teamCodes: teamCodes.map(String) };
  return teamsOf(pool, s).length === s.teamCodes.length ? s : null;
}

/** 저장된 글자 → 하던 게임. 깨졌거나 지금 선수 목록과 안 맞으면 null (새 게임으로 시작) */
export function decodeProgress(pool: GamePool, raw: string | null): GameProgress | null {
  if (!raw) return null;
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v.picks !== "string") return null;
  const parts = v.picks.split(",");
  if (parts.length !== GAME_SLOTS.length) return null;
  const all = new Map<string, GameCandidate>();
  for (const e of pool.eras) for (const t of e.teams) for (const c of t.candidates) all.set(`${c.id}:${c.seasonCode}`, c);
  const lineup = emptyLineup();
  for (let i = 0; i < parts.length; i++) {
    if (!parts[i]) continue;
    const c = all.get(parts[i]);
    if (!c || !slotGroupsFor(c.position).includes(GAME_SLOTS[i]) || lineup.some((p) => p?.id === c.id)) return null;
    lineup[i] = c;
  }
  if (foreignCount(lineup) > GAME_FOREIGN_MAX) return null;
  let spin: Spin | null = null;
  if (v.spin && !isLineupFull(lineup)) {
    spin = parseSpin(pool, v.spin);
    if (!spin || !spinCandidates(pool, spin).some((c) => canPick(lineup, c))) return null;
  }
  let last: LastPick | null = null;
  const rawLast = v.last as { slot?: unknown; spin?: unknown } | null;
  if (!spin && rawLast && typeof rawLast.slot === "number") {
    const c = lineup[rawLast.slot];
    const s = parseSpin(pool, rawLast.spin);
    if (c && s && teamOfCandidate(pool, s, c)) last = { slot: rawLast.slot, spin: s };
  }
  if (!spin && lineup.every((c) => c === null)) return null;
  return { lineup, spin, teamSkip: v.teamSkip === true, eraSkip: v.eraSkip === true, last };
}
