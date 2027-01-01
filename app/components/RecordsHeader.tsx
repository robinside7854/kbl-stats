"use client";
// "레전드" 메뉴 머리말 + 탭 한 줄 (2026-12-07 사용자: 과거 영광·명예의 전당처럼 향수를 부르는 콘텐츠를 따로 — 이번 시즌 화면은 SeasonHubHeader).
// 옛 "기록" 메뉴(2026-10-06 리더보드 + 역대 기록)에서 시즌별·시상 레이스는 "이번 시즌" 메뉴로 갔다.
// 한눈에(/legends — 2026-12-07 첫 화면, 탭마다 대표 기록) · 통산(/records) · 한 경기 최다 · 한 시즌 최다 · 수상(/records/awards) · 외국 선수 전당(/records/foreign) · 추억의 팀(/records/teams) · 드래프트(/records/draft)
// + "더 보기": 클러치(/records/clutch) · 프로필(/records/profile). 지금 보고 있는 탭이면 줄에 그대로 보인다.
// 탭이 많아 폰에서는 이 줄만 옆으로 밀린다(페이지는 밀리지 않음) — 지금 탭이 처음부터 보이게 줄을 그 탭까지 옮겨 둔다.
// 탭은 각자 주소라 링크로 옮긴다. GA4: filter_change screen=records filter=tab.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { GlossaryKey } from "@/lib/glossary";
import InfoLink from "./InfoLink";
import { trackFilters } from "./track";
import { Nb } from "./MetaLine";

export type RecordsTab = "overview" | "career" | "game" | "season" | "clutch" | "awards" | "draft" | "foreign" | "teams" | "profile";

// short: 폰(640px 미만)에서 줄인 이름
// more: "더 보기" 안에 접어 두는 탭 (2026-12-07 GA4 4주 조회가 적은 탭). 지금 보고 있는 탭이면 줄에 그대로 보인다
const TABS: { key: RecordsTab; label: string; short?: string; more?: boolean; href: string }[] = [
  { key: "overview", label: "한눈에", href: "/legends" },
  { key: "career", label: "통산", href: "/records" },
  { key: "game", label: "한 경기 최다", short: "한 경기", href: "/records/game" },
  { key: "season", label: "한 시즌 최다", short: "한 시즌", href: "/records/season" },
  { key: "awards", label: "수상", href: "/records/awards" },
  { key: "foreign", label: "외국 선수 전당", short: "외국 선수", href: "/records/foreign" },
  { key: "teams", label: "추억의 팀", href: "/records/teams" },
  { key: "draft", label: "드래프트", href: "/records/draft" },
  { key: "clutch", label: "클러치", more: true, href: "/records/clutch" },
  { key: "profile", label: "프로필", more: true, href: "/records/profile" },
];

/** 제목 옆 ⓘ 가 풀이하는 용어 (없는 탭은 "역대 통산 순위") */
const HEADER_TERM: Partial<Record<RecordsTab, GlossaryKey | null>> = { teams: null, overview: null, draft: "draftClass", foreign: "foreignHall", clutch: "clutch", profile: "profileRanks" };

/**
 * scope: 제목 위 범위 한 줄(예: "25-26 KBL 정규시즌"). 없으면 안 그린다.
 * topic: 화면 읽기·검색용 제목 꼬리("KBL 역대 통산 순위") — 눈에 보이는 제목은 메뉴 이름 그대로
 * lead: 탭 아래 첫 문장 — 묻는 것에 바로 답한다 (lib/lead)
 * asOf: 기준 한 줄("10월 7일 경기까지 반영", lib/games asOfLabel) — 지난 시즌 리더보드처럼 상관없는 화면은 안 넘긴다
 */
export default function RecordsHeader({ tab, scope, asOf, topic, lead }: { tab: RecordsTab; scope?: string; leadersSeason?: number; asOf?: string | null; topic?: string; lead?: string | null }) {
  const listRef = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState(false);
  const hidden = TABS.filter((t) => t.more && t.key !== tab);
  const shown = more ? TABS : TABS.filter((t) => !t.more || t.key === tab);
  useEffect(() => {
    // 지금 탭이 줄 밖(오른쪽)에 있으면 줄만 옆으로 옮긴다 (scrollIntoView 는 페이지 세로 위치까지 건드려서 쓰지 않는다)
    const ul = listRef.current;
    const on = ul?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!ul || !on) return;
    const right = on.offsetLeft + on.offsetWidth;
    if (right > ul.clientWidth) ul.scrollLeft = right - ul.clientWidth + 16;
  }, [tab]);
  return (
    <header className="mb-3">
      {(scope || asOf) && (
        <p className="text-sub font-medium text-ink-3">
          {scope}
          {scope && asOf && " · "}
          {asOf}
        </p>
      )}
      <h1 className="mt-0.5 flex items-center gap-1 text-h1 font-bold">
        레전드 {topic && <span className="sr-only">· {topic}</span>}
        {HEADER_TERM[tab] !== null && <InfoLink term={HEADER_TERM[tab] ?? "records"} className="ml-1" />}
      </h1>
      <nav aria-label="레전드 종류" className="mt-3 border-b border-line">
        <ul ref={listRef} className="relative -mb-px flex overflow-x-auto [scrollbar-width:none]">
          {shown.map((t) => {
            const on = t.key === tab;
            return (
              <li key={t.key} className="shrink-0">
                <Link
                  href={t.href}
                  aria-current={on ? "page" : undefined}
                  onClick={() => !on && trackFilters("records", { tab: t.key })}
                  className={`focus-ring-inset flex h-11 items-center whitespace-nowrap border-b-2 px-2.5 text-body transition-colors duration-200 sm:px-3 lg:px-4 ${
                    on ? "border-ink font-bold text-ink" : "border-transparent font-medium text-ink-3 hover:text-ink"
                  }`}
                >
                  {t.short ? (
                    <>
                      <span className="sm:hidden">{t.short}</span>
                      <span className="hidden sm:inline">{t.label}</span>
                    </>
                  ) : (
                    t.label
                  )}
                </Link>
              </li>
            );
          })}
          {!more && hidden.length > 0 && (
            <li className="shrink-0">
              <button
                type="button"
                aria-expanded={false}
                onClick={() => {
                  setMore(true);
                  trackFilters("records", { more_tabs: "open" });
                }}
                className="focus-ring-inset flex h-11 cursor-pointer items-center whitespace-nowrap border-b-2 border-transparent px-2.5 text-body font-medium text-ink-3 transition-colors duration-200 hover:text-ink sm:px-3 lg:px-4"
              >
                더 보기 +{hidden.length}
              </button>
            </li>
          )}
        </ul>
      </nav>
      {lead && <p className="mt-3 text-body text-ink-2"><Nb text={lead} /></p>}
    </header>
  );
}
