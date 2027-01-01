// 시즌 순위표 (PLAN.md §2-1). 빌드 시점에 JSON을 읽어 순위표에 필요한 필드만 클라이언트로 넘긴다.
// 시즌 어워즈는 2026-10-06 "기록" 메뉴 수상 탭(/records/awards)으로 옮김. "이 시즌 한 경기 최다" 카드도 여기서 만들어 넘긴다 (lib/data loadSeasonHighCards — 데이터 없으면 빈 배열 → 숨김).
import { seasonShortLabel } from "@/lib/career";
import { breadcrumbNode, seasonSearchLabel } from "@/lib/seo";
import type { Metadata } from "next";
import { ogImagePath, shareMetadata, SITE_URL } from "@/lib/share";
import { notFound } from "next/navigation";
import { listSeasonsWithPlayers, loadSeasonData, loadSeasonHighCards, toCardTeams, toLeaderPlayers, isSeasonOngoing, dataAsOfDate, loadLeaderPrevious, seasonQualify } from "@/lib/data";
import { asOfLabel } from "@/lib/games";
import { loadScoringRaces } from "@/lib/data-race";
import LeadersView from "@/app/components/LeadersView";
import SiteNav from "@/app/components/SiteNav";
import StructuredData from "@/app/components/StructuredData";
import { leadersLead } from "@/lib/lead";
import { filterLeaders, formatStat, topLeaders, type LeaderStatKey } from "@/lib/leaders";
import SourceFooter from "@/app/components/SourceFooter";

// 빌드 때 만든 시즌 외에는 404 (선수 0명 시즌 포함)
export const dynamicParams = false;

export function generateStaticParams() {
  return listSeasonsWithPlayers().map((s) => ({ seasonCode: String(s.seasonCode) }));
}

type Params = Promise<{ seasonCode: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { seasonCode } = await params;
  const season = loadSeasonData(Number(seasonCode));
  return shareMetadata({
    title: season ? `${seasonSearchLabel(season.seasonLabel)} KBL 득점 순위 · 리바운드·어시스트 선수 순위` : "KBL 선수 순위",
    description: `${season ? `${seasonSearchLabel(season.seasonLabel)} ` : ""}KBL 정규시즌 득점·리바운드·어시스트·스틸·블록·3점 부문별 1~3위와 전체 순위.` + " 경기당/합계, 포지션·국적(국내/외국/아시아쿼터), 팀별로 나눠 봅니다. 비영리 팬 프로젝트.",
    path: `/season/${seasonCode}/leaders`,
    image: ogImagePath.leaders(Number(seasonCode)),
  });
}

export default async function LeadersPage({ params }: { params: Params }) {
  const { seasonCode } = await params;
  const season = loadSeasonData(Number(seasonCode));
  if (!season || season.players.length === 0) notFound();

  const teams = toCardTeams(season);
  const ongoing = isSeasonOngoing(season.seasonCode);
  const asOfDate = ongoing ? dataAsOfDate() : null;

  // 첫 문장: 표의 기본 상태(경기당·기본 표본)와 같은 1위
  const qualified = filterLeaders(toLeaderPlayers(season), { origin: "all", teamCode: null, rule: seasonQualify(season.seasonCode) });
  const LEAD_CATS: [LeaderStatKey, string, string][] = [["points", "득점", "점"], ["reb", "리바운드", "개"], ["ast", "어시스트", "개"]];
  const lead = leadersLead(seasonSearchLabel(season.seasonLabel), LEAD_CATS.map(([key, label, unit]) => ({
    label,
    rows: topLeaders(qualified, key, "perGame", 3).map((e) => ({ rank: e.rank, name: e.player.nameKo, value: `경기당 ${formatStat(e.value, key, "perGame")}${unit}` })),
  })));

  return (
    <>
      <StructuredData nodes={[breadcrumbNode(SITE_URL, [{ name: "홈", path: "/" }, { name: `${seasonSearchLabel(season.seasonLabel)} 선수 순위`, path: `/season/${season.seasonCode}/leaders` }])]} />
      <SiteNav seasons={listSeasonsWithPlayers()} seasonCode={season.seasonCode} view="leaders" wide />
      <LeadersView
        seasonCode={season.seasonCode}
        seasonLabel={season.seasonLabel}
        players={toLeaderPlayers(season)}
        teams={teams}
        seasonHighs={loadSeasonHighCards(season)}
        ongoing={ongoing}
        current={listSeasonsWithPlayers()[0]?.seasonCode === season.seasonCode}
        asOf={asOfDate ? asOfLabel(asOfDate) : null}
        lead={lead}
        previous={loadLeaderPrevious(season.seasonCode)}
        race={loadScoringRaces(season.seasonCode)}
      />
      <SourceFooter fetchedAt={season.fetchedAt} wide />
    </>
  );
}
