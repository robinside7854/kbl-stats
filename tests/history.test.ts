// 기록 메뉴 리그 변화·드래프트·외국 선수 명예의 전당 규칙 검증 (2026-10-16).
// 실행: npx tsx tests/history.test.ts
import assert from "node:assert/strict";
import { draftAwardPoints, draftClassGrades, draftClassHonors, draftLegends, draftOrder, draftYearFromParam, draftYearHref, draftYears, fullTitles, hasDuplicatePicks, pickLabel, pickShort, type DraftPick } from "../lib/draft";
import { hallReasons, honorChips, majorAwardCount, rankForeignSeasons, sortHall, type HallSortable } from "../lib/hall";
import type { PlayerAward } from "../lib/types";

// ── 드래프트 ──
const dp = (id: string, round: number | null, pick: number | null, points: number, games = 100): DraftPick => ({ id, round, pick, games, points, reb: 0, ast: 0, stl: 0, blk: 0 });
assert.equal(pickLabel(1, 3), "1라운드 3순위");
assert.equal(pickLabel(null, null), "순위 미상");
assert.equal(pickShort(2, 6), "2-6");
assert.equal(pickShort(null, 1), "–");
assert.deepEqual(draftOrder([dp("c", 2, 1, 0), dp("x", null, null, 0), dp("a", 1, 2, 0), dp("b", 1, 1, 0)]).map((r) => r.id), ["b", "a", "c", "x"]);
// 그 해 수상 합계: 우승 → 정규리그 MVP → 챔프전 MVP … 받은 것만, 같은 시즌 중복은 한 번, 많이 받은 선수 먼저
const honors = draftClassHonors([
  { id: "a", nameKo: "가", championships: [11, 13, 13], awards: [{ key: "mvp", seasonCode: 11 }, { key: "finalsMvp", seasonCode: 13 }, { key: "rookie", seasonCode: 9 }] },
  { id: "b", nameKo: "나", championships: [11], awards: [{ key: "foreignMvp", seasonCode: 11 }, { key: "allStarMvp", seasonCode: 11 }] },
  { id: "c", nameKo: "다" },
]);
assert.deepEqual(honors.map((h) => [h.key, h.times, h.players.map((p) => `${p.nameKo}${p.times}`).join(",")]), [
  ["champion", 3, "가2,나1"],
  ["mvp", 1, "가1"],
  ["finalsMvp", 1, "가1"],
  ["rookie", 1, "가1"],
]);
assert.deepEqual(draftClassHonors([{ id: "c", nameKo: "다" }]), []);
assert.equal(hasDuplicatePicks([dp("a", 1, 1, 0), dp("b", 1, 1, 0)]), true);
assert.equal(hasDuplicatePicks([dp("a", 1, 1, 0), dp("b", 1, 2, 0), dp("c", null, null, 0), dp("d", null, null, 0)]), false);
assert.deepEqual(draftYears([{ draft: { year: 2015, round: 1, pick: 1 } }, { draft: null }, { draft: { year: 2020, round: 1, pick: 1 } }, { draft: { year: 2015, round: 1, pick: 2 } }]), [2020, 2015]);
assert.equal(draftYearFromParam("2015", [2020, 2015]), 2015);
assert.equal(draftYearFromParam("1990", [2020, 2015]), 2020);
assert.equal(draftYearFromParam(null, []), null);
assert.equal(draftYearHref(2015), "/records/draft?year=2015");
// 동기 비교 등급: 1위는 늘 S, 한 경기 반짝은 위로 못 가고, 점수가 같으면 같은 등급, 동기가 적으면 없음
const cls = [dp("top", 1, 1, 5000, 300), dp("two", 1, 2, 3000, 300), dp("flash", 3, 1, 25, 1), dp("t1", 2, 1, 600, 100), dp("t2", 2, 2, 600, 100), dp("zero", 3, 2, 0, 1)];
const gr = draftClassGrades(cls);
assert.equal(gr.get("top"), "S");
assert.equal(gr.get("two"), "B");
assert.equal(gr.get("t1"), gr.get("t2"));
assert.ok("SABCDF".indexOf(gr.get("flash")!) > "SABCDF".indexOf(gr.get("t1")!));
assert.equal(draftClassGrades(cls.slice(0, 4)).size, 0);
assert.equal(draftClassGrades(cls.map((r) => ({ ...r, points: 0 }))).size, 0);
// 상 점수: 받을 때마다 더하고 같은 시즌 중복은 한 번, 올스타전·외국선수 MVP 는 0
assert.equal(draftAwardPoints([{ key: "mvp", seasonCode: 11 }, { key: "mvp", seasonCode: 11 }, { key: "mvp", seasonCode: 13 }, { key: "defensive", seasonCode: 13 }, { key: "allStarMvp", seasonCode: 13 }, { key: "foreignMvp", seasonCode: 13 }]), 24);
assert.equal(draftAwardPoints(undefined), 0);
const close = [dp("top", 1, 1, 5000, 300), dp("two", 1, 2, 4800, 300), ...cls.slice(2)];
assert.equal(draftClassGrades(close).get("top"), "S");
const awarded = draftClassGrades(close.map((r) => (r.id === "two" ? { ...r, awards: [{ key: "mvp" as const, seasonCode: 11 }] } : r)));
assert.equal(awarded.get("two"), "S");
assert.notEqual(awarded.get("top"), "S");
// 우승: 절반 이상 뛴 시즌만, 같은 시즌 중복은 한 번, 점수를 더한다
const mg = new Map([[11, 54], [13, 54]]);
assert.equal(fullTitles([11, 11, 13], [{ seasonCode: 11, games: 27 }, { seasonCode: 13, games: 5 }], mg), 1);
assert.equal(fullTitles([11], [], mg), 0);
assert.equal(draftClassGrades(close.map((r) => (r.id === "two" ? { ...r, titles: 2 } : r))).get("two"), "S");
// 역대 반열이면 동기 1위가 아니어도 S
assert.equal(draftClassGrades(close, new Set(["two"])).get("two"), "S");
assert.equal(draftClassGrades(close, new Set(["two"])).get("top"), "S");
assert.deepEqual([...draftLegends(close)].sort(), ["top", "two"]);
console.log("history: 드래프트 통과");

// ── 외국 선수 명예의 전당 ──
const aw = (key: PlayerAward["key"], ...codes: number[]): PlayerAward[] => codes.map((seasonCode) => ({ key, seasonCode }));
assert.deepEqual(hallReasons({ id: "a", seasons: 1, games: 50, points: 1000, awards: aw("foreignMvp", 11) }), ["major"]);
assert.deepEqual(hallReasons({ id: "b", seasons: 3, games: 150, points: 3000, awards: aw("best5", 11) }), []); // 베스트5 1회는 부족
assert.deepEqual(hallReasons({ id: "c", seasons: 3, games: 150, points: 3000, awards: aw("best5", 11, 13) }), ["best5"]);
assert.deepEqual(hallReasons({ id: "d", seasons: 5, games: 250, points: 5000, awards: [] }), ["long"]);
assert.deepEqual(hallReasons({ id: "e", seasons: 4, games: 250, points: 9000, awards: [] }), []); // 5시즌 미만
// 같은 시즌 중복 수상은 한 번
assert.equal(majorAwardCount([...aw("foreignMvp", 11, 11), ...aw("finalsMvp", 11), ...aw("best5", 11)]), 2);

const hm = (id: string, points: number, games: number, awards: PlayerAward[] = [], championships: number[] = []): HallSortable => ({ id, nameKo: id, points, games, awards, championships });
const members = [hm("가", 10000, 600), hm("나", 7000, 300, aw("foreignMvp", 1, 3, 5)), hm("다", 3000, 100, aw("finalsMvp", 2), [2, 4])];
assert.deepEqual(sortHall(members, "points").map((m) => m.id), ["가", "나", "다"]);
assert.deepEqual(sortHall(members, "awards").map((m) => m.id), ["나", "다", "가"]);
assert.deepEqual(sortHall(members, "ppg").map((m) => m.id), ["다", "나", "가"]);
assert.equal(members[0].id, "가"); // 원본 그대로

assert.deepEqual(
  honorChips([...aw("foreignMvp", 11, 13), ...aw("best5", 11), ...aw("defense5", 11)], [11, 13]).map((c) => [c.label, c.gold]),
  [["우승 2", true], ["외국선수 MVP 2", true], ["베스트5", false]],
);
assert.deepEqual(honorChips(undefined, undefined), []);

// 한 시즌 순위: 자격 있는 줄만, 경기당 득+리+어, 같은 값 = 같은 순위
const fl = (id: string, games: number, points: number, ok = true) => ({ id, seasonCode: 1, games, points, reb: 0, ast: 0, ok });
const fs = rankForeignSeasons([fl("a", 10, 300), fl("b", 20, 600), fl("c", 10, 400, false), fl("d", 10, 200)], 2);
assert.deepEqual(fs.map((r) => [r.id, r.rank, r.value]), [["a", 1, 30], ["b", 1, 30]]);
console.log("history: 외국 선수 명예의 전당 통과");
