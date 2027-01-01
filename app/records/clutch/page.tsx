// "레전드" 메뉴 · 클러치 탭 (/records/clutch, 2026-10-28 사용자 기준): 구분(정규·플옵·챔프전) × 기간(통산·시즌) 위닝샷·버저비터·클러치 득점(야투율 포함) 순위 + 위닝샷 목록.
// 재료는 시즌 games.json·playoff-clutch.json 의 winning·clutch(공홈 문자중계 4쿼터·연장, lib/clutch) → lib/data loadClutchLists·loadWinningShotLists.
import type { Metadata } from "next";
import { ogImagePath, shareMetadata, SITE_URL } from "@/lib/share";
import { clutchSeasonOptions, dataAsOfLabel, listSeasonsWithPlayers, loadClutchLists, loadSeasonData, loadWinningShotLists } from "@/lib/data";
import { clutchListKey, pickRecordList } from "@/lib/records";
import RecordsHeader from "@/app/components/RecordsHeader";
import { ClutchRecordsView } from "@/app/components/RecordTabViews";
import SiteNav from "@/app/components/SiteNav";
import StructuredData from "@/app/components/StructuredData";
import { breadcrumbNode } from "@/lib/seo";
import SourceFooter from "@/app/components/SourceFooter";

export const metadata: Metadata = shareMetadata({
  title: "KBL 위닝샷·버저비터·클러치 득점 순위",
  description: "KBL 위닝샷·버저비터 횟수와 클러치 득점 순위 — 정규시즌·플레이오프, 통산·시즌별. 4쿼터·연장 남은 2분 미만 6점 차 이내 기준. 비영리 팬 프로젝트.",
  path: "/records/clutch", image: ogImagePath.records(),
});

export default function RecordsClutchPage() {
  const seasons = listSeasonsWithPlayers();
  const latest = seasons[0];
  return (
    <>
      <StructuredData nodes={[breadcrumbNode(SITE_URL, [{ name: "홈", path: "/" }, { name: "레전드", path: "/legends" }, { name: "클러치·위닝샷", path: "/records/clutch" }])]} />
      <SiteNav seasons={seasons} seasonCode={latest?.seasonCode ?? 0} view="records" wide />
      <main className="mx-auto max-w-page px-4 pt-5">
        <RecordsHeader tab="clutch" asOf={dataAsOfLabel()} topic="KBL 위닝샷·클러치 기록" />
        {/* 처음 보이는 목록 하나(정규시즌 통산 위닝샷)만 — 다른 구분·기간·부문은 고를 때 /records/data/clutch·winning/… */}
        <ClutchRecordsView
          data={pickRecordList(loadClutchLists(), clutchListKey("regular", "all", "winning"))}
          seasons={clutchSeasonOptions()}
          shots={loadWinningShotLists()[clutchListKey("regular", "all", "shots")] ?? []}
        />
      </main>
      <SourceFooter fetchedAt={latest ? loadSeasonData(latest.seasonCode)?.fetchedAt : undefined} wide />
    </>
  );
}
