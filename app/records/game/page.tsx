// 역대 기록 · 한 경기 최다 (/records/game, 2026-10-03): 부문별 역대 한 경기 최다 기록 — 정규시즌·플레이오프·챔프전 따로.
// 재료는 선수별 통산 한 경기 최다(색인 careerHighs, KBL 공홈 선수 기록) → lib/data loadGameHighLists.
import type { Metadata } from "next";
import { ogImagePath, shareMetadata, SITE_URL } from "@/lib/share";
import { dataAsOfLabel, listSeasonsWithPlayers, loadGameHighLists, loadSeasonData } from "@/lib/data";
import { SEASON_HIGH_LEADER_KEYS } from "@/lib/highs";
import { filterRecordList, gameHighListKey, pickRecordList } from "@/lib/records";
import RecordsHeader from "@/app/components/RecordsHeader";
import { GameHighsView } from "@/app/components/RecordTabViews";
import SiteNav from "@/app/components/SiteNav";
import StructuredData from "@/app/components/StructuredData";
import { breadcrumbNode } from "@/lib/seo";
import { singleBestLead } from "@/lib/lead";
import SourceFooter from "@/app/components/SourceFooter";

export const metadata: Metadata = shareMetadata({
  title: "KBL 한 경기 최다 득점·리바운드·어시스트 역대 기록",
  description: "KBL 역대 한 경기 최다 득점·리바운드·어시스트·스틸·블록·3점 기록. 정규시즌·플레이오프·챔프전 따로. 비영리 팬 프로젝트.",
  path: "/records/game", image: ogImagePath.records(),
});

export default function RecordsGamePage() {
  const seasons = listSeasonsWithPlayers();
  const latest = seasons[0];
  const highs = loadGameHighLists();
  const top = filterRecordList(highs.lists[gameHighListKey("regular", "pts")] ?? [], "all", false, 1);
  const lead = singleBestLead("KBL 한 경기 최다 득점", top.map((r) => ({ rank: r.rank, name: highs.people[r.id]?.nameKo ?? r.id, value: `${r.value}${r.unit}`, sub: r.sub })));
  return (
    <>
      <StructuredData nodes={[breadcrumbNode(SITE_URL, [{ name: "홈", path: "/" }, { name: "레전드", path: "/legends" }, { name: "한 경기 최다", path: "/records/game" }])]} />
      <SiteNav seasons={seasons} seasonCode={latest?.seasonCode ?? 0} view="records" wide />
      <main className="mx-auto max-w-page px-4 pt-5">
        <RecordsHeader tab="game" asOf={dataAsOfLabel()} topic="KBL 한 경기 최다 기록" lead={lead} />
        {/* 처음 보이는 목록 하나만 — 나머지는 고를 때 /records/data/game/… (2026-10-12) */}
        <GameHighsView data={pickRecordList(loadGameHighLists(), gameHighListKey("regular", SEASON_HIGH_LEADER_KEYS[0]))} />
      </main>
      <SourceFooter fetchedAt={latest ? loadSeasonData(latest.seasonCode)?.fetchedAt : undefined} wide />
    </>
  );
}
