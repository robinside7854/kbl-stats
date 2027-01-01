// 역대 기록 · 한 시즌 최다 (/records/season, 2026-10-03): 한 시즌 합계·경기당 최다 — 정규시즌·플레이오프·챔프전 따로.
// 정규시즌은 시즌 파일, 플레이오프·챔프전은 postseason.json(서버 A gameCode 03,04 / 04) → lib/data loadSeasonBestLists.
import type { Metadata } from "next";
import { ogImagePath, shareMetadata, SITE_URL } from "@/lib/share";
import { dataAsOfLabel, hasPostseasonData, listSeasonsWithPlayers, loadSeasonBestLists, loadSeasonData } from "@/lib/data";
import { filterRecordList, pickRecordList, SEASON_BEST_STATS, seasonBestListKey } from "@/lib/records";
import RecordsHeader from "@/app/components/RecordsHeader";
import { SeasonBestsView } from "@/app/components/RecordTabViews";
import SiteNav from "@/app/components/SiteNav";
import StructuredData from "@/app/components/StructuredData";
import { breadcrumbNode } from "@/lib/seo";
import { singleBestLead } from "@/lib/lead";
import SourceFooter from "@/app/components/SourceFooter";

export const metadata: Metadata = shareMetadata({
  title: "KBL 한 시즌 최다 득점·리바운드·어시스트 역대 기록",
  description: "KBL 역대 한 시즌 최다 득점·리바운드·어시스트·3점·더블더블. 합계와 경기당, 정규시즌·플레이오프·챔프전 따로. 비영리 팬 프로젝트.",
  path: "/records/season", image: ogImagePath.records(),
});

export default function RecordsSeasonPage() {
  const seasons = listSeasonsWithPlayers();
  const latest = seasons[0];
  const bests = loadSeasonBestLists();
  const top = filterRecordList(bests.lists[seasonBestListKey("regular", "points", "total")] ?? [], "all", false, 1);
  const lead = singleBestLead("KBL 한 시즌 최다 득점", top.map((r) => ({ rank: r.rank, name: bests.people[r.id]?.nameKo ?? r.id, value: `${r.value}${r.unit}`, sub: r.sub })));
  return (
    <>
      <StructuredData nodes={[breadcrumbNode(SITE_URL, [{ name: "홈", path: "/" }, { name: "레전드", path: "/legends" }, { name: "한 시즌 최다", path: "/records/season" }])]} />
      <SiteNav seasons={seasons} seasonCode={latest?.seasonCode ?? 0} view="records" wide />
      <main className="mx-auto max-w-page px-4 pt-5">
        <RecordsHeader tab="season" asOf={dataAsOfLabel()} topic="KBL 한 시즌 최다 기록" lead={lead} />
        {/* 처음 보이는 목록 하나만 — 나머지는 고를 때 /records/data/season/… (2026-10-12) */}
        <SeasonBestsView data={pickRecordList(loadSeasonBestLists(), seasonBestListKey("regular", SEASON_BEST_STATS[0].key, "total"))} hasPostseason={hasPostseasonData()} />
      </main>
      <SourceFooter fetchedAt={latest ? loadSeasonData(latest.seasonCode)?.fetchedAt : undefined} wide />
    </>
  );
}
