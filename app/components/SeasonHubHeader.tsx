"use client";
// "이번 시즌" 메뉴 머리말 + 탭 한 줄 (2026-12-07 사용자: 지금 시즌만 보는 팬을 위한 메뉴를 따로 — 옛 기록은 "레전드" 메뉴(RecordsHeader)).
// 일정(/season/{코드}/schedule) · 순위(/teams — 지금 팀 카드·표·플레이오프 확률) · 기록(/season/{코드}/leaders) · 시상 레이스(/records/race).
// 지난 시즌 일정·기록을 볼 때는 제목이 "25-26 시즌" 이 된다. GA4: filter_change screen=season_hub filter=tab.
import Link from "next/link";
import { trackFilters } from "./track";
import { Nb } from "./MetaLine";

export type SeasonHubTab = "schedule" | "standings" | "leaders" | "race";

const TABS: { key: SeasonHubTab; label: string; href: (c: number) => string }[] = [
  { key: "schedule", label: "일정", href: (c) => `/season/${c}/schedule` },
  { key: "standings", label: "순위", href: () => "/teams" },
  { key: "leaders", label: "기록", href: (c) => `/season/${c}/leaders` },
  { key: "race", label: "시상 레이스", href: () => "/records/race" },
];

/**
 * seasonCode: 일정·기록 탭이 갈 시즌 (보통 지금 시즌, 지난 시즌 화면이면 그 시즌)
 * seasonShort + current: 제목 — 지금 시즌이면 "이번 시즌", 아니면 "25-26 시즌"
 * scope·asOf: 제목 위 한 줄
 * topic: 화면 읽기·검색용 제목 꼬리 · lead: 탭 아래 첫 문장 (lib/lead)
 */
export default function SeasonHubHeader({ tab, seasonCode, seasonShort, current = true, scope, asOf, topic, lead }: {
  tab: SeasonHubTab;
  seasonCode: number;
  seasonShort?: string;
  current?: boolean;
  scope?: string;
  asOf?: string | null;
  topic?: string;
  lead?: string | null;
}) {
  return (
    <header className="mb-3">
      {(scope || asOf) && (
        <p className="text-sub font-medium text-ink-3">
          {scope}
          {scope && asOf && " · "}
          {asOf}
        </p>
      )}
      <h1 className="mt-0.5 text-h1 font-bold">{current || !seasonShort ? "이번 시즌" : `${seasonShort} 시즌`}{topic && <span className="sr-only"> · {topic}</span>}</h1>
      <nav aria-label="이번 시즌 보기" className="mt-3 border-b border-line">
        <ul className="-mb-px flex overflow-x-auto [scrollbar-width:none]">
          {TABS.map((t) => {
            const on = t.key === tab;
            return (
              <li key={t.key} className="shrink-0">
                <Link
                  href={t.href(seasonCode)}
                  aria-current={on ? "page" : undefined}
                  onClick={() => !on && trackFilters("season_hub", { tab: t.key })}
                  className={`focus-ring-inset flex h-11 items-center whitespace-nowrap border-b-2 px-3 text-body transition-colors duration-200 lg:px-4 ${
                    on ? "border-ink font-bold text-ink" : "border-transparent font-medium text-ink-3 hover:text-ink"
                  }`}
                >
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {lead && <p className="mt-3 text-body text-ink-2"><Nb text={lead} /></p>}
    </header>
  );
}
