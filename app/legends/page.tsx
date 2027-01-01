// 레전드 메뉴 첫 화면 "한눈에" (/legends, 2026-12-07 사용자: 레전드 첫 화면도 정리). 각 탭의 대표 기록을 한 화면에 모으고,
// 묶음마다 자세한 탭으로 이어 준다: 통산 1~3위(6부문) → 한 경기 최다 1위 → 가장 많이 들어 올린 선수(우승·MVP) → 외국 선수 명예의 전당 → 추억의 팀.
// 계산은 전부 빌드 때 — 순위 규칙은 lib/records, 재료는 lib/data·lib/data-history (각 탭과 같은 값).
import type { Metadata } from "next";
import { ogImagePath, shareMetadata } from "@/lib/share";
import { seasonRangeLabel } from "@/lib/career";
import { AWARD_RANK_DEFS, listSeasonsWithPlayers, loadAwardLists, loadCareerTotals, loadGameHighLists, loadSeasonData, loadTeamIndex } from "@/lib/data";
import { loadForeignHall } from "@/lib/data-history";
import { filterRecordList, formatRecord, gameHighListKey, rankCareerTotals, RECORD_STATS, type RecordStatKey } from "@/lib/records";
import LegendsView, { type LegendRow, type LegendGroup } from "@/app/components/LegendsView";
import SiteNav from "@/app/components/SiteNav";
import SourceFooter from "@/app/components/SourceFooter";

export const metadata: Metadata = shareMetadata({
  title: "KBL 레전드 · 역대 기록 1위·최다 우승·MVP",
  description: "1997년부터 KBL 통산 기록 1위, 한 경기 최다 기록, 우승·MVP 최다, 외국 선수 명예의 전당, 추억의 팀까지 한눈에. 비영리 팬 프로젝트.",
  path: "/legends", image: ogImagePath.records(),
});

const CAREER_KEYS: RecordStatKey[] = ["points", "reb", "ast", "stl", "blk", "tpm"];
const GAME_KEYS = ["pts", "reb", "ast", "stl", "blk", "tpm"] as const;
const GAME_LABELS: Record<(typeof GAME_KEYS)[number], string> = { pts: "득점", reb: "리바운드", ast: "어시스트", stl: "스틸", blk: "블록", tpm: "3점 성공" };
const AWARD_KEYS = ["champion", "mvp", "finalsMvp"];

/** "03-04 · TG삼보 · vs 전자랜드 · 2004.03.07" → 좁은 카드용 "04.03.07 · vs 전자랜드 · TG삼보" (시즌은 날짜로 알 수 있어 뺀다) */
function shortGameSub(sub: string): string {
  const [, team, ...rest] = sub.split(" · ");
  const date = rest.find((x) => /^\d{4}\./.test(x));
  return [date?.slice(2), rest.find((x) => x.startsWith("vs ")), team].filter(Boolean).join(" · ");
}

/** 시즌이 셋 이상이면 처음과 마지막만: "06-07 ~ 18-19" — 횟수는 오른쪽 숫자에 있다 */
function shortSeasons(sub: string): string {
  const list = sub.split(" · ");
  return list.length > 2 ? `${list[0]} ~ ${list[list.length - 1]}` : sub;
}

export default function LegendsPage() {
  const seasons = listSeasonsWithPlayers();
  const latest = seasons[0];
  const oldest = seasons[seasons.length - 1];
  const totals = loadCareerTotals();

  // 통산 1~3위 (합계, 국적 전체)
  const career: LegendGroup[] = CAREER_KEYS.map((key) => {
    const def = RECORD_STATS.find((d) => d.key === key)!;
    const rows: LegendRow[] = rankCareerTotals(totals, key, "total", "all").slice(0, 3).map((r) => ({
      rank: r.rank,
      id: r.total.id,
      nameKo: r.total.nameKo,
      photoUrl: r.total.photoUrl,
      color: r.total.lastTeamColor,
      value: formatRecord(r.value, key, "total"),
      unit: def.unit,
      sub: `${r.total.lastTeam} · ${seasonRangeLabel(r.total.firstLabel, r.total.lastLabel)}`,
    }));
    return { key, label: def.label, href: `/records${key === "points" ? "" : `?cat=${key}`}`, rows };
  });

  // 한 경기 최다 1위 (정규시즌)
  const highs = loadGameHighLists();
  const game: LegendGroup[] = GAME_KEYS.map((key) => {
    const items = filterRecordList(highs.lists[gameHighListKey("regular", key)] ?? [], "all", false, 1).slice(0, 2);
    const rows: LegendRow[] = items.map((r) => {
      const p = highs.people[r.id];
      return { rank: r.rank, id: r.id, nameKo: p?.nameKo ?? r.id, photoUrl: p?.photoUrl ?? null, color: p?.color ?? "#6b7280", value: r.value, unit: r.unit, sub: shortGameSub(r.sub) };
    });
    return { key, label: GAME_LABELS[key], href: `/records/game${key === "pts" ? "" : `?cat=${key}`}`, rows };
  });

  // 가장 많이 들어 올린 선수 (우승·MVP·챔프전 MVP 1~3위)
  const awardData = loadAwardLists();
  const awards: LegendGroup[] = AWARD_KEYS.flatMap((key) => {
    const def = AWARD_RANK_DEFS.find((d) => d.key === key);
    if (!def) return [];
    const rows: LegendRow[] = filterRecordList(awardData.lists[key] ?? [], "all", false, 3).slice(0, 3).map((r) => {
      const p = awardData.people[r.id];
      return { rank: r.rank, id: r.id, nameKo: p?.nameKo ?? r.id, photoUrl: p?.photoUrl ?? null, color: p?.color ?? "#6b7280", value: r.value, unit: r.unit, sub: shortSeasons(r.sub) };
    });
    return [{ key, label: def.label, href: `/records/awards${key === "champion" ? "" : `?cat=${key}`}`, rows }];
  });

  // 외국 선수 명예의 전당 — 통산 득점 많은 6명 (전당 목록 자체는 이름순이라 첫 화면은 득점순으로)
  const hall = loadForeignHall();
  const hallRows: LegendRow[] = [...hall.members].sort((a, b) => b.points - a.points).slice(0, 6).map((m, i) => ({
    rank: i + 1,
    id: m.id,
    nameKo: m.nameKo,
    photoUrl: m.photoUrl,
    color: m.color.primary,
    value: m.ppg.toFixed(1),
    unit: "점",
    sub: `${m.span} · ${m.seasons}시즌`,
  }));

  // 추억의 팀
  const pastTeams = loadTeamIndex()
    .filter((t) => !t.active)
    .map((t) => ({ code: t.brand.teamCode, name: t.brand.name, shortName: t.brand.shortName, logoUrl: t.brand.logoUrl, color: t.brand.color, span: t.spanLabel, championships: t.championships }));

  return (
    <>
      <SiteNav seasons={seasons} seasonCode={latest?.seasonCode ?? 0} view="records" wide />
      <LegendsView
        scope={oldest && latest ? `KBL 정규시즌 · ${seasonRangeLabel(oldest.seasonLabel, latest.seasonLabel)}` : ""}
        career={career}
        game={game}
        awards={awards}
        hall={hallRows}
        hallCount={hall.members.length}
        pastTeams={pastTeams}
      />
      <SourceFooter fetchedAt={latest ? loadSeasonData(latest.seasonCode)?.fetchedAt : undefined} wide />
    </>
  );
}
