// 지금 팀 순위 (2026-10-04 모든 팀 화면 → 2026-12-07 "이번 시즌" 메뉴 순위 탭): 이번 시즌 성적 카드 또는 시즌별 순위 표 + 플레이오프 확률. 팀 카드 → /team/코드.
// 추억의 팀은 /records/teams("레전드" 메뉴).
import type { Metadata } from "next";
import { shareMetadata, SITE_URL } from "@/lib/share";
import { breadcrumbNode, seasonSearchLabel } from "@/lib/seo";
import { computeStandings, headToHeadWins, notableStreak } from "@/lib/games";
import { seasonShortLabel } from "@/lib/career";
import { dataAsOfLabel, gameTeamInfos, isSeasonOngoing, loadSeasonPredictions, listSeasonsWithPlayers, loadSeasonData, loadSeasonCards, loadSeasonGames, loadTeamIndex, toCardTeams } from "@/lib/data";
import { teamScoringLeaders } from "@/lib/cardview";
import type { StandingsSeason, StandingTeam } from "@/app/components/StandingsTable";
import SiteNav from "@/app/components/SiteNav";
import StructuredData from "@/app/components/StructuredData";
import { standingsLead } from "@/lib/lead";
import SourceFooter from "@/app/components/SourceFooter";
import TeamsIndexView from "@/app/components/TeamsIndexView";
import SeasonHubHeader from "@/app/components/SeasonHubHeader";

const META_SEASON = seasonSearchLabel(listSeasonsWithPlayers()[0]?.seasonLabel ?? "");

export const metadata: Metadata = shareMetadata({
  title: `${META_SEASON} KBL 순위 · 프로농구 팀 순위·플레이오프 확률`,
  description: `${META_SEASON} KBL 프로농구 팀 순위·플레이오프 확률·팀별 득점 1위, 시즌별 순위 표와 상대 전적. 비영리 팬 프로젝트.`,
  path: "/teams",
});

export default function TeamsPage() {
  const seasons = listSeasonsWithPlayers();
  const latest = seasons[0];
  const standings = latest ? computeStandings(loadSeasonGames(latest.seasonCode)) : [];
  const records = Object.fromEntries(standings.map((r) => [r.teamCode, { wins: r.wins, losses: r.losses, rank: r.rank, diff: r.games > 0 ? (r.pointsFor - r.pointsAgainst) / r.games : null, streak: notableStreak(r) }]));
  // "표로 보기": 시즌마다 순위 표 (2026-10-06 — 따로 있던 팀 순위 화면을 여기로 합침, 최신 시즌 먼저)
  const standingsSeasons: StandingsSeason[] = seasons.flatMap((s) => {
    const season = loadSeasonData(s.seasonCode);
    if (!season) return [];
    const teams: Record<string, StandingTeam> = {};
    for (const t of toCardTeams(season)) teams[t.teamCode] = { shortName: t.shortName, logoUrl: t.logoUrl, color: t.color };
    const rows = s.seasonCode === latest?.seasonCode ? standings : computeStandings(loadSeasonGames(s.seasonCode));
    return [{
      seasonCode: s.seasonCode,
      seasonShort: seasonShortLabel(season.seasonLabel),
      rows,
      h2h: headToHeadWins(rows.map((r) => r.teamCode), loadSeasonGames(s.seasonCode)),
      teams,
      championCode: season.champion?.teamCode ?? null,
      ongoing: isSeasonOngoing(s.seasonCode),
    }];
  });
  // 플레이오프 확률 (진행 중 시즌만, lib/predict — 2026-10-16)
  const pred = latest ? loadSeasonPredictions(latest.seasonCode) : null;
  // 팀 이름·로고는 경기 일정 팀표(아직 경기 없는 팀은 직전 시즌 팀표 — gameTeamInfos)
  const latestTeams = latest ? gameTeamInfos(latest.seasonCode) : {};
  const odds = pred
    ? {
        seasonCode: pred.seasonCode,
        rows: pred.odds,
        teams: latestTeams,
        remaining: Object.keys(pred.winProbs).length,
      }
    : null;
  // 팀 카드 득점 1위 (이번 시즌 기본 표본 기준, 2026-10-21)
  const latestCards = latest ? loadSeasonCards(latest.seasonCode) : null;
  const leaders = latestCards ? teamScoringLeaders(latestCards) : {};
  return (
    <>
      <StructuredData nodes={[breadcrumbNode(SITE_URL, [{ name: "홈", path: "/" }, { name: "팀 순위", path: "/teams" }])]} />
      <SiteNav seasons={seasons} seasonCode={latest?.seasonCode ?? 0} view="standings" />
      <TeamsIndexView
        mode="now"
        header={<SeasonHubHeader tab="standings" seasonCode={latest?.seasonCode ?? 0} topic="KBL 팀 순위" lead={standingsLead(META_SEASON, standings.map((r) => ({ ...r, name: latestTeams[r.teamCode]?.shortName ?? r.name })))} />}
        teams={loadTeamIndex()}
        seasonCode={latest?.seasonCode ?? 0}
        seasonShort={latest ? seasonShortLabel(loadSeasonData(latest.seasonCode)?.seasonLabel ?? latest.seasonLabel) : ""}
        records={records}
        standings={standingsSeasons}
        asOf={dataAsOfLabel()}
        odds={odds}
        leaders={leaders}
      />
      <SourceFooter />
    </>
  );
}
