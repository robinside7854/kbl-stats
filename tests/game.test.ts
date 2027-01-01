// lib/game.ts 검증: 시대 구간·칸·외국 선수 한도·슬롯 돌리기·전력·시즌 시뮬레이션·공유 주소 + 실제 풀로 난이도 (npm run test:game)
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  canPick, decodeLineupParam, recheckLineup, emptyLineup, encodeLineupParam, GAME_FOREIGN_MAX, GAME_SEASON_GAMES, isLineupFull, openSlotsFor,
  pickBlockReason, placePick, sortByScore, filterByPositionChip, sortCandidatesBy, nextSort, lineupTotals, respinEra, respinTeam, seededRng, simulateSeason, sortCandidates, spin, spinCandidates, teamsOf, teamOfCandidate, GAME_SPIN_TEAMS, teamRating,
  winProbability, lineupBonuses, schoolChemistryComment, CHEM_SCHOOL_BONUS, CHEM_PRIME_BONUS, CHEM_CHAMP_PER, type GameCandidate, type GamePool, type Lineup, type Spin,
} from "../lib/game";
import type { Position } from "../lib/types";
import { decodeProgress, encodeProgress } from "../lib/game-progress";
import { restoreFavorite, withRemoved } from "../lib/favorites";

const c = (id: string, position: Position, foreign = false, score = 50, axes = [50, 50, 50, 50, 50, 50], seasonCode = 47): GameCandidate => ({
  id, nameKo: `선수${id}`, seasonCode, season: "25-26", position, foreign, photoUrl: null, score, axes, ppg: 10, rpg: 5, apg: 3, spg: 1, bpg: 0.5, tpPct: 30,
  span: "25-26", seasonCount: 1,
});

// 칸: 가드 2 · 포워드 2 · 센터 1, GF 는 가드·포워드, FC 는 포워드·센터
let l: Lineup = emptyLineup();
assert.deepEqual(openSlotsFor(l, c("1", "G")), [0, 1]);
assert.deepEqual(openSlotsFor(l, c("1", "GF")), [0, 1, 2, 3]);
assert.deepEqual(openSlotsFor(l, c("1", "FC")), [2, 3, 4]);
assert.deepEqual(openSlotsFor(l, c("1", "C")), [4]);
l = placePick(placePick(l, 0, c("g1", "G")), 1, c("g2", "G"));
assert.equal(canPick(l, c("g3", "G")), false);
assert.equal(pickBlockReason(l, c("g3", "G")), "가드 칸 다 참");
assert.equal(canPick(l, c("gf", "GF")), true);                    // 가드는 찼어도 포워드 칸
assert.equal(canPick(l, c("g1", "F")), false);                    // 같은 선수(다른 시즌이어도) 두 번 금지
assert.equal(pickBlockReason(l, c("g1", "F")), "이미 뽑은 선수");
// 외국 선수 최대 2명
l = placePick(placePick(emptyLineup(), 0, c("f1", "G", true)), 4, c("f2", "C", true));
assert.equal(GAME_FOREIGN_MAX, 2);
assert.equal(canPick(l, c("f3", "F", true)), false);
assert.equal(pickBlockReason(l, c("f3", "F", true)), "외국 선수 2명 다 참");
assert.equal(canPick(l, c("d1", "F")), true);
// 아시아쿼터는 외국인 슬롯에 세지 않는다
assert.equal(canPick(l, { ...c("a1", "F"), asia: true }), true);
assert.equal(pickBlockReason(l, { ...c("a1", "F"), asia: true }), null);
assert.equal(isLineupFull(l), false);
console.log("game: 칸·외국 선수 한도 통과");

// 슬롯: 시즌 하나 + 팀 3개, 시즌 반복 가능, 고를 선수가 있는 팀만, 다시 돌리기
const team = (teamCode: string, cands: GameCandidate[]) => ({ teamCode, name: `팀${teamCode}`, logoUrl: null, color: { primary: "#000", secondary: "#fff" } as never, candidates: cands });
const season = (index: number, teams: ReturnType<typeof team>[]) => ({ index, label: `S${index}`, seasonCodes: [index], teams });
const pool5: GamePool = {
  eras: [
    season(0, [team("10", [c("a", "G")]), team("20", [c("b", "C", true)]), team("30", [c("c0", "F")]), team("40", [c("d0", "F")]), team("50", [c("e0", "G")])]),
    season(1, [team("10", [c("c", "F")]), team("30", [c("d", "G")]), team("60", [c("e", "C")])]),
  ],
};
assert.equal(GAME_SPIN_TEAMS, 3);
// 팀 3개, 서로 다르고 그 시즌 팀
for (let seed = 1; seed < 40; seed++) {
  const s = spin(pool5, emptyLineup(), seededRng(seed))!;
  assert.equal(s.teamCodes.length, 3);
  assert.equal(new Set(s.teamCodes).size, 3);
  for (const t of s.teamCodes) assert.ok(pool5.eras[s.era].teams.some((x) => x.teamCode === t));
  assert.equal(spinCandidates(pool5, s).length, 3);
}
// 두 시즌 다 나온다 (앞 라운드와 같은 시즌도 가능)
assert.deepEqual(new Set(Array.from({ length: 50 }, (_, i) => spin(pool5, emptyLineup(), seededRng(i + 1))!.era)), new Set([0, 1]));
// 고를 선수가 없는 팀은 안 나온다: 가드 칸이 차고 외국 선수가 다 차면 시즌 0 은 팀 30·40 둘만
const gFull = placePick(placePick(placePick(placePick(emptyLineup(), 0, c("g1", "G")), 1, c("g2", "G")), 2, c("x", "F", true)), 4, c("y", "C", true));
for (let seed = 1; seed < 50; seed++) {
  const s = spin(pool5, gFull, seededRng(seed))!;
  const allowed = s.era === 0 ? ["30", "40"] : ["10"];
  assert.deepEqual([...s.teamCodes].sort(), allowed);
}
// 팀 다시: 같은 시즌, 지금 팀은 빼고 새로 (남는 팀이 모자라면 지금 팀으로 채움)
const s0: Spin = { era: 0, teamCodes: ["10", "20", "30"] };
for (let seed = 1; seed < 30; seed++) {
  const r = respinTeam(pool5, s0, emptyLineup(), seededRng(seed))!;
  assert.equal(r.era, 0);
  assert.equal(r.teamCodes.length, 3);
  assert.ok(r.teamCodes.includes("40") && r.teamCodes.includes("50")); // 새 팀 둘은 반드시, 한 자리는 지금 팀에서
}
assert.equal(respinTeam({ eras: [season(0, [team("10", [c("a", "G")])])] }, { era: 0, teamCodes: ["10"] }, emptyLineup(), seededRng(1)), null); // 바꿀 팀이 없으면 null
// 시즌 다시: 다른 시즌, 지금 팀이 그 시즌에도 있으면 그대로 두고 없는 자리만 채움
for (let seed = 1; seed < 30; seed++) {
  const r = respinEra(pool5, s0, emptyLineup(), seededRng(seed))!;
  assert.equal(r.era, 1);
  assert.deepEqual(r.teamCodes.slice(0, 2), ["10", "30"]); // 시즌 1 에 있는 지금 팀(10·30)은 유지
  assert.equal(r.teamCodes[2], "60");
}
assert.equal(respinEra({ eras: [pool5.eras[0]] }, s0, emptyLineup(), seededRng(3)), null); // 시즌이 하나뿐이면 못 바꿈
// 겹치는 팀이 가장 많은 시즌을 고른다
const pool3: GamePool = { eras: [...pool5.eras, season(2, [team("10", [c("f", "G")]), team("20", [c("g", "F")]), team("30", [c("h", "C")])])] };
for (let seed = 1; seed < 30; seed++) assert.equal(respinEra(pool3, s0, emptyLineup(), seededRng(seed))!.era, 2);
// 후보 → 그 선수의 팀
const sp: Spin = { era: 1, teamCodes: ["10", "30", "60"] };
assert.deepEqual(teamsOf(pool5, sp).map((t) => t.teamCode), ["10", "30", "60"]);
assert.equal(teamOfCandidate(pool5, sp, pool5.eras[1].teams[1].candidates[0])?.teamCode, "30");
// 같은 선수는 시즌이 달라도 한 번만 (선수 번호로 판단)
const sameA = c("p1", "G", false, 80, undefined, 45);
const sameB = c("p1", "F", false, 90, undefined, 47);
const withA = placePick(emptyLineup(), 0, sameA);
assert.equal(canPick(withA, sameB), false);
assert.equal(pickBlockReason(withA, sameB), "이미 뽑은 선수");
// 화면 정렬은 득점순(점수 무관), 시뮬레이션 정렬은 점수순
assert.deepEqual(sortCandidates([{ ...c("1", "G", false, 90), ppg: 8 }, { ...c("2", "G", false, 60), ppg: 20 }]).map((x) => x.id), ["2", "1"]);
assert.deepEqual(sortByScore([{ ...c("1", "G", false, 90), ppg: 8 }, { ...c("2", "G", false, 60), ppg: 20 }]).map((x) => x.id), ["1", "2"]);
// 포지션 칩: 겸업은 두 칩에 / 정렬 칩: 내림·오름, 같으면 득점
const mix = [{ ...c("g", "G"), rpg: 2 }, { ...c("gf", "GF"), rpg: 4 }, { ...c("f", "F"), rpg: 6 }, { ...c("fc", "FC"), rpg: 8, ppg: 12 }, { ...c("cc", "C"), rpg: 8, ppg: 15 }];
assert.deepEqual(filterByPositionChip(mix, "G").map((x) => x.id), ["g", "gf"]);
assert.deepEqual(filterByPositionChip(mix, "F").map((x) => x.id), ["gf", "f", "fc"]);
assert.deepEqual(filterByPositionChip(mix, "C").map((x) => x.id), ["fc", "cc"]);
assert.equal(filterByPositionChip(mix, "all").length, 5);
assert.deepEqual(sortCandidatesBy(mix, "rpg", "desc").map((x) => x.id), ["cc", "fc", "f", "gf", "g"]); // 8·8 은 득점 높은 cc 먼저
assert.deepEqual(sortCandidatesBy(mix, "rpg", "asc").map((x) => x.id), ["g", "gf", "f", "cc", "fc"]);
// 머리글 정렬: 포지션 G→GF→F→FC→C, 팀 이름, 3P% 없는 선수는 방향과 관계없이 맨 뒤
assert.deepEqual(sortCandidatesBy(mix, "pos", "asc").map((x) => x.id), ["g", "gf", "f", "fc", "cc"]);
assert.deepEqual(sortCandidatesBy(mix, "pos", "desc").map((x) => x.id), ["cc", "fc", "f", "gf", "g"]);
const teamName: Record<string, string> = { g: "SK", gf: "KCC", f: "LG", fc: "DB", cc: "KT" };
assert.deepEqual(sortCandidatesBy(mix, "team", "asc", (x) => teamName[x.id]).map((x) => teamName[x.id]), ["DB", "KCC", "KT", "LG", "SK"]);
const tp = [{ ...c("a", "G"), tpPct: 40 }, { ...c("b", "G"), tpPct: null }, { ...c("d", "G"), tpPct: 25 }];
assert.deepEqual(sortCandidatesBy(tp, "tpPct", "desc").map((x) => x.id), ["a", "d", "b"]);
assert.deepEqual(sortCandidatesBy(tp, "tpPct", "asc").map((x) => x.id), ["d", "a", "b"]);
// 같은 열 다시 → 방향 전환, 다른 열 → 글자 열은 오름·숫자 열은 내림
assert.deepEqual(nextSort({ key: "ppg", dir: "desc" }, "ppg"), { key: "ppg", dir: "asc" });
assert.deepEqual(nextSort({ key: "ppg", dir: "desc" }, "name"), { key: "name", dir: "asc" });
assert.deepEqual(nextSort({ key: "name", dir: "asc" }, "tpPct"), { key: "tpPct", dir: "desc" });
assert.deepEqual(lineupTotals([c("1", "G"), c("2", "G")]), { ppg: 20, rpg: 10, apg: 6, spg: 2, bpg: 1 });
console.log("game: 슬롯 돌리기 통과");

// 가산점: 동문 케미(같은 학교 3명+)·프라임 타임(프라임 시즌 2명+)·우승 DNA(정규리그 1위 팀 1명당)
{
  const p = (id: string, extra: Partial<GameCandidate>) => ({ ...c(id, "G"), ...extra });
  const two = [p("a", { school: "연세대" }), p("b", { school: "연세대" }), p("c", { school: "고려대" }), p("d", {}), p("e", {})];
  assert.deepEqual(lineupBonuses(two), []); // 2명은 아님
  const three = [p("a", { school: "연세대", prime: true }), p("b", { school: "연세대" }), p("c", { school: "연세대", regularChamp: true }), p("d", { prime: true, regularChamp: true }), p("e", {})];
  const bs = lineupBonuses(three);
  assert.deepEqual(bs.map((b) => [b.key, b.points, b.detail]), [
    ["school", CHEM_SCHOOL_BONUS, "연세대 3명"],
    ["prime", CHEM_PRIME_BONUS, "프라임 시즌 2명"],
    ["champion", CHEM_CHAMP_PER * 2, "정규리그 1위 팀 2명"],
  ]);
  assert.ok(schoolChemistryComment(bs[0]).includes("연세대"));
  assert.ok(lineupBonuses([p("a", { prime: true })]).length === 0); // 프라임 1명은 아님
  // 전력 = 가산점 전 + 가산점, 100 상한
  const r3 = teamRating(three);
  assert.ok(Math.abs(r3.rating - (r3.base + CHEM_SCHOOL_BONUS + CHEM_PRIME_BONUS + CHEM_CHAMP_PER * 2)) < 1e-9);
  const top = [1, 2, 3, 4, 5].map((i) => p(String(i), { score: 99, axes: [100, 100, 100, 100, 100, 100], school: "중앙대", prime: true }));
  assert.equal(teamRating(top).rating, 100);
  console.log("game: 가산점 통과");
}

// 역할 케미 (2026-11-08): 궂은일 담당 +, 볼은 하나 −
{
  const { BALL_FREE_PTS, BALL_MAX, GLUE_BONUS } = await import("../lib/game");
  const p = (id: string, extra: Partial<GameCandidate>) => ({ ...c(id, "G"), ...extra });
  const glue = [p("a", { axes: [40, 85, 50, 50, 50, 50] }), p("b", {}), p("c", {}), p("d", {}), p("e", {})];
  assert.deepEqual(lineupBonuses(glue).map((b) => [b.key, b.points]), [["glue", GLUE_BONUS]]);
  // 공격이 높은 수비수는 궂은일 담당이 아니다
  assert.deepEqual(lineupBonuses([p("a", { axes: [80, 95, 50, 50, 50, 50] }), p("b", {}), p("c", {}), p("d", {}), p("e", {})]), []);
  // 득점 합 80 이하는 감점 없음, 넘은 10점마다 −0.5, 최대 −1.5
  const scorers = (each: number) => ["a", "b", "c", "d", "e"].map((id) => p(id, { ppg: each }));
  assert.deepEqual(lineupBonuses(scorers(BALL_FREE_PTS / 5)), []);
  assert.deepEqual(lineupBonuses(scorers(20)).map((b) => [b.key, b.points]), [["ball", -1]]); // 100점 → −1
  assert.equal(lineupBonuses(scorers(40)).find((b) => b.key === "ball")!.points, -BALL_MAX);
  assert.ok(teamRating(scorers(20)).rating < teamRating(scorers(10)).rating);
  console.log("game: 역할 케미 통과");
}

// 이 팀에서 예상 기록·예상 MVP (2026-11-08, 2026-11-09 다섯 기록 모두)
{
  const { projectLineup, shareStat, PROJ_POOL, PROJ_TEAM_MAX, PROJ_PLAYER_MIN, PROJ_PLAYER_MAX, deltaText } = await import("../lib/game-projection");
  const p = (id: string, extra: Partial<GameCandidate>) => ({ ...c(id, "G"), ...extra });
  // 합이 몫보다 작으면 조금 는다 (최대 PROJ_TEAM_MAX 배), 같은 선수들이면 똑같이
  const small = ["a", "b", "c", "d", "e"].map((id) => p(id, { ppg: 10, rpg: 3, apg: 2, spg: 0.5, bpg: 0.2 }));
  const s1 = shareStat(small, "ppg");
  assert.ok(s1.factor > 1 && s1.factor <= PROJ_TEAM_MAX);
  assert.ok(s1.values.every((v) => Math.abs(v - s1.values[0]) < 1e-9 && v > 10));
  // 올스타 다섯 명: 득점 합이 줄고, 능력 축 높은 쪽이 덜 깎인다
  const stars = [
    p("a", { ppg: 25, rpg: 4, apg: 6, axes: [90, 50, 30, 50, 90, 95] }),
    p("b", { ppg: 25, rpg: 4, apg: 6, axes: [60, 50, 30, 50, 20, 30] }),
    p("c", { ppg: 20, rpg: 10, apg: 2, axes: [50, 50, 95, 50, 30, 50] }),
    p("d", { ppg: 18, rpg: 10, apg: 2, axes: [50, 50, 20, 50, 30, 50] }),
    p("e", { ppg: 15, rpg: 6, apg: 3 }),
  ];
  const s2 = projectLineup(stars);
  const sum = (k: "ppg" | "rpg" | "apg") => s2.rows.reduce((t, r) => t + r[k], 0);
  assert.ok(s2.teamFactor.ppg < 1 && sum("ppg") < 103);
  assert.ok(sum("ppg") > PROJ_POOL.ppg - 1, "합이 몫 근처까지만 준다");
  assert.ok(s2.rows[0].ppg > s2.rows[1].ppg, "같은 득점이면 공격·효율 높은 쪽이 공을 더 받는다");
  assert.ok(s2.rows[0].apg > s2.rows[1].apg, "어시는 리딩 축");
  assert.ok(s2.rows[2].rpg > s2.rows[3].rpg, "리바는 리바운드 축");
  // 다섯 기록 모두 바뀐다 (그대로인 칸이 없다) + 한 사람 변화는 범위 안
  s2.rows.forEach((r, i) => {
    for (const k of ["ppg", "rpg", "apg"] as const) {
      assert.ok(r[k] !== stars[i][k], `${r.id} ${k} 바뀜`);
      assert.ok(r[k] >= stars[i][k] * PROJ_PLAYER_MIN - 0.05 && r[k] <= stars[i][k] * PROJ_PLAYER_MAX + 0.05);
    }
  });
  assert.equal(s2.mvpId, "a");
  assert.equal(deltaText(-2.24), "−2.2");
  assert.equal(deltaText(1.26), "+1.3");
  assert.equal(deltaText(0.04), "0");
  console.log("game: 예상 기록·MVP 통과");
}


// 플레이오프 (2026-11-08): 폼 배율·시리즈 확률·1위만·같은 라인업 같은 결과
{
  const { playoffForm, seriesWinProb, vsWinProb, simulatePlayoffs, isPlayoffSeed, GAME_PLAYOFF_SEED_WINS, PLAYOFF_FORM_MAX, PLAYOFF_FORM_MIN, PLAYOFF_NO_RECORD_FORM, playoffRating, leaguePlayoffRatio } =
    await import("../lib/game-playoffs");
  const line = (min: number, eff: number) => ({ games: 10, minutes: min, points: eff, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, ftm: 0, fta: 0 });
  assert.equal(playoffForm(line(300, 300), line(300, 300)), 1);
  assert.ok(playoffForm(line(300, 300), line(300, 400)) > 1);
  assert.ok(playoffForm(line(300, 300), line(300, 200)) < 1);
  assert.equal(playoffForm(line(300, 300), line(3000, 30000)), PLAYOFF_FORM_MAX);
  assert.equal(playoffForm(line(300, 300), line(3000, 0)), PLAYOFF_FORM_MIN);
  assert.equal(playoffForm(line(300, 300), { ...line(0, 0), games: 0 }), PLAYOFF_NO_RECORD_FORM);
  // 리그 전체가 떨어졌으면 그만큼 감안 (리그 0.9배 · 선수 0.9배 → 그대로)
  assert.ok(Math.abs(leaguePlayoffRatio([{ regular: line(300, 300), playoff: line(300, 270) }]) - 0.9) < 1e-9);
  assert.equal(playoffForm(line(300, 300), line(300, 270), 0.9), 1);
  // 시리즈 확률: 반반이면 50%, 한 경기 확률보다 시리즈가 강자에게 유리
  assert.ok(Math.abs(seriesWinProb(0.5, 4) - 0.5) < 1e-9);
  assert.ok(seriesWinProb(0.6, 4) > 0.6);
  assert.ok(Math.abs(seriesWinProb(0.7, 1) - 0.7) < 1e-9);
  assert.ok(Math.abs(vsWinProb(0.5, 0.5) - 0.5) < 1e-9 && vsWinProb(0.8, 0.5) === 0.8);
  // 1위만
  const five = [c("1", "G"), c("2", "G"), c("3", "F"), c("4", "F"), c("5", "C")];
  assert.equal(isPlayoffSeed(GAME_PLAYOFF_SEED_WINS - 1), false);
  assert.equal(simulatePlayoffs(five, GAME_PLAYOFF_SEED_WINS - 1), null);
  const strong = five.map((x) => ({ ...x, score: 95, axes: [95, 95, 95, 95, 95, 95], po: { g: 10, ppg: 20, rpg: 5, apg: 3, f: 1.05 } }));
  const a = simulatePlayoffs(strong, 50)!;
  const b = simulatePlayoffs(strong, 50)!;
  assert.deepEqual(a.rounds.map((r) => r.games), b.rounds.map((r) => r.games));
  assert.ok(a.titleProb > 0 && a.titleProb < 1);
  assert.ok(playoffRating(strong).rating > teamRating(strong).rating, "플옵 폼이 좋으면 전력이 오른다");
  for (const r of a.rounds) assert.ok(r.wins === r.need || r.losses === r.need);
  assert.equal(a.champion, a.rounds.length === 2 && a.rounds.every((r) => r.won));
  // 선수 활약 (2026-11-09): 경기마다 기록·점수가 승패와 맞고, 같은 라인업은 같은 기록, MVP 는 우승했을 때만
  assert.deepEqual(a.rounds.map((r) => r.box), b.rounds.map((r) => r.box));
  for (const r of a.rounds) {
    assert.equal(r.box.length, r.games.length);
    r.box.forEach((g, i) => {
      assert.equal(g.win, r.games[i]);
      assert.ok(g.win ? g.score > g.oppScore : g.score < g.oppScore);
      assert.equal(g.lines.length, 5);
      assert.ok(g.lines.every((l) => Number.isInteger(l.ppg) && l.ppg >= 0));
      const top = g.lines.find((l) => l.id === g.topId)!;
      assert.ok(g.lines.every((l) => l.ppg <= top.ppg), "최고 활약 = 최다 득점");
    });
    assert.equal(r.averages.length, 5);
    assert.ok(r.averages.some((x) => x.id === r.starId));
  }
  assert.equal(a.finalsMvpId, a.champion ? a.rounds[1].starId : null);
  console.log("game: 플레이오프 통과");
}

// 전력: 평균 75% + 축 최고값 평균 25%, 약점 축
const lineup5 = [c("1", "G", false, 80, [90, 10, 10, 90, 90, 90]), c("2", "G", false, 80, [10, 10, 10, 10, 10, 10]), c("3", "F", false, 80, [10, 10, 10, 10, 10, 10]), c("4", "F", false, 80, [10, 10, 10, 10, 10, 10]), c("5", "C", false, 80, [10, 10, 10, 10, 10, 10])];
const r = teamRating(lineup5);
assert.equal(r.avgScore, 80);
assert.ok(Math.abs(r.balance - (90 * 4 + 20) / 6) < 1e-9);
assert.ok(Math.abs(r.rating - (0.75 * 80 + 0.25 * r.balance)) < 1e-9);
assert.equal(r.weakest, "defense");
// 승리 확률: 오를수록 커지고, 99 이상이면 1
let prev = -1;
for (let x = 0; x <= 100; x += 0.5) {
  const p = winProbability(x);
  assert.ok(p >= prev && p >= 0 && p <= 1, `단조 ${x}`);
  prev = p;
}
assert.equal(winProbability(100), 1);
assert.ok(winProbability(99) < 0.995 && winProbability(96) >= 0.9); // 99 점이어도 54전 전승은 보장 안 됨(0.988^54 ≈ 52%)
// 시즌: 54경기, 같은 라인업 = 같은 성적
const res = simulateSeason(lineup5);
assert.equal(res.games.length, GAME_SEASON_GAMES);
assert.equal(res.wins + res.losses, GAME_SEASON_GAMES);
assert.deepEqual(simulateSeason(lineup5).games, res.games);
// 최고 점수(99) 다섯 명도 전승이 보장되지는 않는다 (전력 99.25 → 경기당 패배 약 3.5%)
const allStars = simulateSeason(lineup5.map((p) => ({ ...p, score: 99, axes: [100, 100, 100, 100, 100, 100] })));
assert.ok(allStars.rating.rating < 100 && allStars.wins >= 45);
// 전력 100 이면 전승 (곡선 끝점 확인용 가상 라인업)
const perfect = simulateSeason(lineup5.map((p) => ({ ...p, score: 100, axes: [100, 100, 100, 100, 100, 100] })));
assert.equal(perfect.wins, 54);
assert.equal(perfect.longestStreak, 54);
console.log("game: 전력·시즌 통과");

// 공유 주소
const pool2: GamePool = { eras: [{ index: 0, label: "A", seasonCodes: [47], teams: [team("10", lineup5)] }] };
let full: Lineup = emptyLineup();
lineup5.forEach((p, i) => (full = placePick(full, i, p)));
const param = encodeLineupParam(full);
assert.equal(param, "1:47,2:47,3:47,4:47,5:47");
assert.deepEqual(decodeLineupParam(pool2, param)?.map((p) => p.id), ["1", "2", "3", "4", "5"]);
assert.equal(decodeLineupParam(pool2, "2:47,1:47,3:47,5:47,4:47"), null);   // 센터 칸에 포워드
assert.equal(decodeLineupParam(pool2, "1:47,2:47,3:47"), null);
assert.equal(decodeLineupParam(pool2, "1:47,1:47,3:47,4:47,5:47"), null);
assert.equal(decodeLineupParam(pool2, null), null);
// 서버 확인 (주간 순위): 같은 라인업 → 화면과 같은 성적, 풀에 없는 라인업 → null
{
  const re = recheckLineup(pool2, param)!;
  const sim = simulateSeason(lineup5);
  assert.equal(re.wins, sim.wins);
  assert.equal(re.rating, Math.round(sim.rating.rating * 10) / 10);
  assert.equal(re.names.length, 5);
  assert.equal(recheckLineup(pool2, "9:47,2:47,3:47,4:47,5:47"), null);
}
console.log("game: 공유 주소·서버 확인 통과");

// 실제 풀이 있으면 (빌드 후) 난이도 확인: 아무나 뽑기 / 매번 그 팀 득점 1위(화면에서 보이는 정보) / 숨은 점수 1위
// 전승 확률은 굴린 결과를 세지 않고 라인업마다 (경기 승리 확률)^54 를 평균 낸다 — 표본이 적어도 흔들리지 않게
const POOL = "public/game/pool.json";
if (existsSync(POOL)) {
  const pool: GamePool = JSON.parse(readFileSync(POOL, "utf8"));
  assert.ok(pool.eras.length >= 30); // 시즌마다 하나 (새 시즌이 생기면 늘어난다)
  type Strategy = "random" | "ppg" | "score";
  function lineupOf(kind: Strategy, seed: number): GameCandidate[] {
    const rng = seededRng(seed);
    let lu = emptyLineup();
    for (let i = 0; i < 5; i++) {
      const s = spin(pool, lu, rng)!;
      const opts = spinCandidates(pool, s).filter((x) => canPick(lu, x));
      const pick = kind === "random" ? opts[Math.floor(rng() * opts.length)] : kind === "ppg" ? sortCandidates(opts)[0] : sortByScore(opts)[0];
      lu = placePick(lu, openSlotsFor(lu, pick)[0], pick);
    }
    assert.ok(isLineupFull(lu));
    assert.ok(lu.filter((p) => p!.foreign).length <= GAME_FOREIGN_MAX);
    return lu as GameCandidate[];
  }
  const N = 5000;
  function measure(kind: Strategy) {
    const lineups = Array.from({ length: N }, (_, i) => lineupOf(kind, i + 1));
    const wins = lineups.map((l) => simulateSeason(l).wins).sort((x, y) => x - y);
    const perfect = lineups.reduce((sum, l) => sum + winProbability(teamRating(l).rating) ** GAME_SEASON_GAMES, 0) / N;
    return { median: wins[N / 2], perfect };
  }
  const rand = measure("random");
  const ppg = measure("ppg");
  const score = measure("score");
  console.log(
    `game: 실제 풀 — 아무나 중앙 ${rand.median}승 · 득점 1위만 중앙 ${ppg.median}승·전승 ${(ppg.perfect * 100).toFixed(2)}% · 점수 1위만 중앙 ${score.median}승·전승 ${(score.perfect * 100).toFixed(2)}%`,
  );
  assert.ok(rand.median >= 10 && rand.median <= 30, "아무나 뽑으면 20승 안팎");
  assert.ok(ppg.median >= 40, "득점 1위만 골라도 40승 이상");
  // 2026-11-08 볼은 하나(득점원만 모으면 감점)로 0.6% → 0.2% 안팎
  assert.ok(ppg.perfect > 0.001 && ppg.perfect < 0.008, "득점 1위만 고르면 전승 0.2% 안팎");
  assert.ok(score.perfect > ppg.perfect && score.perfect < 0.18, "숨은 점수까지 알면 더 높지만 18% 미만");
  // S급(종합 점수 95 이상) 5명 라인업: 전승 약 20% (2026-10-03 사용자 결정)
  const sCands = pool.eras.flatMap((e) => e.teams.flatMap((t) => t.candidates)).filter((x) => x.score >= 95);
  const srng = seededRng(7);
  const sLineups: GameCandidate[][] = [];
  while (sLineups.length < 2000) {
    let lu = emptyLineup();
    for (let t = 0; t < 200 && !isLineupFull(lu); t++) {
      const x = sCands[Math.floor(srng() * sCands.length)];
      if (canPick(lu, x)) lu = placePick(lu, openSlotsFor(lu, x)[0], x);
    }
    if (isLineupFull(lu)) sLineups.push(lu as GameCandidate[]);
  }
  const sPerfect = sLineups.reduce((sum, l) => sum + winProbability(teamRating(l).rating) ** GAME_SEASON_GAMES, 0) / sLineups.length;
  console.log(`game: S급 5명 전승 ${(sPerfect * 100).toFixed(1)}%`);
  assert.ok(sPerfect > 0.14 && sPerfect < 0.26, "S급 5명이면 전승 20% 안팎");
  // 플레이오프 (2026-11-08): 정규리그 1위를 한 라인업만, 우승 확률 평균
  const { simulatePlayoffs } = await import("../lib/game-playoffs");
  const titleRate = (ls: GameCandidate[][]) => {
    const seeds = ls.map((l) => simulatePlayoffs(l, simulateSeason(l).wins)).filter((x) => x !== null);
    return seeds.reduce((t, x) => t + x!.titleProb, 0) / Math.max(1, seeds.length);
  };
  const sTitle = titleRate(sLineups.slice(0, 1000));
  const ppgTitle = titleRate(Array.from({ length: 1000 }, (_, i) => lineupOf("ppg", i + 1)));
  console.log(`game: 플레이오프 우승 — S급 5명 ${(sTitle * 100).toFixed(0)}% · 득점 1위만 ${(ppgTitle * 100).toFixed(0)}%`);
  assert.ok(sTitle > 0.5 && sTitle < 0.8, "S급 5명 우승 65% 안팎");
  assert.ok(ppgTitle > 0.15 && ppgTitle < 0.4, "득점 1위만이면 우승 25% 안팎");
}

// 정규리그 1위 고르기 (우승 DNA 재료): 동률이면 공식 1위 이름으로, 공동 1위는 둘 다
{
  const { pickRegularChampions } = await import("../lib/game-pool");
  assert.deepEqual(pickRegularChampions([{ teamCode: "45", names: ["현대"] }], "현대"), ["45"]);
  assert.deepEqual(pickRegularChampions([{ teamCode: "10", names: ["현대모비스", "울산 모비스"] }, { teamCode: "06", names: ["KT", "부산 KT"] }], "모비스"), ["10"]);
  assert.deepEqual(pickRegularChampions([{ teamCode: "55", names: ["SK", "서울 SK"] }, { teamCode: "16", names: ["DB", "원주 DB"] }], "공동1위\n원주DB 서울SK"), ["55", "16"]);
  assert.deepEqual(pickRegularChampions([{ teamCode: "50", names: ["LG"] }], null), []); // 진행 중 시즌
  console.log("game: 정규리그 1위 통과");
}


// 결과 공유 (2026-10-27): 주소 칸 ↔ ?l= 값, 권유 글
{
  const { lineupToSlug, slugToLineup, shareCta, shareText, gameResultPath, gameResultImagePath } = await import("../lib/game-share");
  const l = "291085:47,290776:45,255032:12,291488:47,291671:45";
  const slug = lineupToSlug(l)!;
  assert.equal(slug, "291085-47_290776-45_255032-12_291488-47_291671-45");
  assert.equal(slugToLineup(slug), l);
  assert.equal(lineupToSlug("abc,1:2"), null);
  assert.equal(slugToLineup("1-2_x"), null);
  assert.equal(gameResultPath(slug), `/game/r/${slug}`);
  assert.equal(gameResultImagePath(slug), `/game/og/${slug}`);
  assert.match(shareText(48), /48승 6패/);
  assert.match(shareText(54), /전승/);
  assert.match(shareText(50, true), /50승 4패래요/);
  assert.match(shareCta(30, true).title, /30승 24패/);
  assert.notEqual(shareCta(54, false).title, shareCta(20, false).title);
  console.log("game: 결과 공유 통과");
}
console.log("game: 전부 통과");

// 하던 게임 이어 하기 (lib/game-progress): 그대로 되살아나고, 깨진 값·규칙에 안 맞는 값은 버린다
{
  const pick = (era: number, t: number) => pool5.eras[era].teams[t].candidates[0];
  const s0: Spin = { era: 0, teamCodes: ["10", "30", "40"] };
  const s1: Spin = { era: 1, teamCodes: ["30", "60"] };
  const one = placePick(emptyLineup(), 0, pick(0, 0));
  assert.equal(encodeProgress({ lineup: emptyLineup(), spin: null, teamSkip: true, eraSkip: true, last: null }), null);
  // 슬롯이 나온 상태: 같은 슬롯·남은 횟수 그대로 (새로고침으로 다시 뽑기 불가)
  const mid = { lineup: one, spin: s1, teamSkip: false, eraSkip: true, last: null };
  assert.deepEqual(decodeProgress(pool5, encodeProgress(mid)), mid);
  // 방금 뽑은 직후: 취소할 수 있는 정보까지
  const picked1 = { lineup: one, spin: null, teamSkip: true, eraSkip: false, last: { slot: 0, spin: s0 } };
  assert.deepEqual(decodeProgress(pool5, encodeProgress(picked1)), picked1);
  // 취소 정보가 그 선수와 안 맞으면 취소만 못 한다
  assert.equal(decodeProgress(pool5, encodeProgress({ ...picked1, last: { slot: 0, spin: s1 } }))!.last, null);
  assert.equal(decodeProgress(pool5, null), null);
  assert.equal(decodeProgress(pool5, "{"), null);
  assert.equal(decodeProgress(pool5, "null"), null);
  assert.equal(decodeProgress(pool5, JSON.stringify({ picks: "zzz:1,,,,", spin: null })), null);
  assert.equal(decodeProgress(pool5, JSON.stringify({ picks: encodeLineupParam(placePick(emptyLineup(), 4, pick(0, 0))), spin: null })), null); // 가드가 센터 칸
  assert.equal(decodeProgress(pool5, JSON.stringify({ picks: encodeLineupParam(one), spin: { era: 9, teamCodes: ["10"] } })), null);
}
// 즐겨찾기 되돌리기: 원래 자리로, 여러 명을 이어서 빼도 줄 순서 유지
assert.deepEqual(restoreFavorite(["1", "3"], { id: "2", index: 1 }), ["1", "2", "3"]);
assert.deepEqual(restoreFavorite(["1", "2"], { id: "2", index: 0 }), ["1", "2"]);
assert.deepEqual(withRemoved(["3"], [{ id: "1", index: 0 }, { id: "2", index: 0 }]), ["1", "2", "3"]);
console.log("game: 이어 하기·즐겨찾기 되돌리기 통과");
