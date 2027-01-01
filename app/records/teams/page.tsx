// 레전드 메뉴 · 추억의 팀 (/records/teams, 2026-12-07 사용자: 향수를 부르는 콘텐츠를 "레전드"로 — 전엔 /teams?tab=past).
// 매각·해체로 코드가 끝난 팀(기아·SBS·나래·대우…). 카드는 지금 팀과 같은 TeamsIndexView(mode past), 카드 → /team/코드.
import type { Metadata } from "next";
import { ogImagePath, shareMetadata, SITE_URL } from "@/lib/share";
import { listSeasonsWithPlayers, loadSeasonData, loadTeamIndex } from "@/lib/data";
import RecordsHeader from "@/app/components/RecordsHeader";
import SiteNav from "@/app/components/SiteNav";
import StructuredData from "@/app/components/StructuredData";
import { breadcrumbNode } from "@/lib/seo";
import SourceFooter from "@/app/components/SourceFooter";
import TeamsIndexView from "@/app/components/TeamsIndexView";

export const metadata: Metadata = shareMetadata({
  title: "KBL 추억의 팀 · 기아·SBS·나래·대우·골드뱅크",
  description: "기아·SBS·나래·대우·골드뱅크 같은 KBL 추억의 팀. 그 시절 성적·우승·레전드와 이어진 팀. 비영리 팬 프로젝트.",
  path: "/records/teams", image: ogImagePath.records(),
});

export default function RecordsTeamsPage() {
  const seasons = listSeasonsWithPlayers();
  const latest = seasons[0];
  return (
    <>
      <StructuredData nodes={[breadcrumbNode(SITE_URL, [{ name: "홈", path: "/" }, { name: "레전드", path: "/legends" }, { name: "추억의 팀", path: "/records/teams" }])]} />
      <SiteNav seasons={seasons} seasonCode={latest?.seasonCode ?? 0} view="records" wide />
      <TeamsIndexView
        mode="past"
        header={<RecordsHeader tab="teams" topic="KBL 추억의 팀" />}
        teams={loadTeamIndex()}
        seasonCode={latest?.seasonCode ?? 0}
        seasonShort=""
        records={{}}
        standings={[]}
      />
      <SourceFooter fetchedAt={latest ? loadSeasonData(latest.seasonCode)?.fetchedAt : undefined} wide />
    </>
  );
}
