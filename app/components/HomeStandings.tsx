// 홈 "팀 순위" 한눈 보기 (2026-12-07 사용자: 홈도 이번 시즌 중심으로). 이번 시즌 10팀 순위·승패·승차·연승/연패·플레이오프 확률.
// 6위와 7위 사이에 플레이오프 선. 줄(팀 이름)을 누르면 팀 페이지, "전체 순위"는 이번 시즌 메뉴 순위 탭(/teams).
// 계산은 app/page.tsx 가 lib/games computeStandings · lib/predict(loadSeasonPredictions) 로 끝내고 결과만 받는다.
// GA4: team_select place=home_standings (새 매개변수 없음)
import Link from "next/link";
import { gamesBehindLabel } from "@/lib/games";
import { oddsText } from "@/lib/predict";
import { TeamLink } from "./EntityLinks";
import type { GameTeamInfo } from "./GameCard";
import { IconChevronRight } from "./icons";
import InfoLink from "./InfoLink";
import StreakText from "./StreakText";
import TeamLogo from "./TeamLogo";
import { FALLBACK_TEAM_COLOR } from "@/lib/teams";

export interface HomeStandingRow {
  teamCode: string;
  rank: number;
  wins: number;
  losses: number;
  gamesBehind: number;
  streak: { label: string; kind: "W" | "L" } | null;
  /** 플레이오프(6위 안) 확률 0~1 · 확정/탈락 — 진행 중 시즌만 */
  odds: { top6: number; sure: "in" | "out" | null } | null;
}

/** KBL 플레이오프는 6위까지 (lib/predict 와 같은 규칙) */
const PLAYOFF_LINE = 6;

/** embedded: 홈에서 새로 나온 기록과 PC 두 칸으로 놓일 때 — 바깥 여백·폭은 부모가 정한다 (2026-12-08) */
export default function HomeStandings({ rows, teams, seasonCode, asOf, embedded = false }: { rows: HomeStandingRow[]; teams: Record<string, GameTeamInfo>; seasonCode: number; asOf?: string | null; embedded?: boolean }) {
  if (rows.length === 0) return null;
  const hasOdds = rows.some((r) => r.odds);
  // 폰은 네 칸: 플레이오프 확률이 있으면(시즌 중) 승차 대신 확률, PC 는 둘 다
  const cols = hasOdds
    ? "grid-cols-[1.75rem_minmax(0,1fr)_4.25rem_3.5rem] sm:grid-cols-[2rem_minmax(0,1fr)_5rem_3.5rem_4.5rem]"
    : "grid-cols-[1.75rem_minmax(0,1fr)_4.5rem_3rem] sm:grid-cols-[2rem_minmax(0,1fr)_5rem_3.5rem]";
  const gbCell = hasOdds ? "hidden sm:block" : "";
  return (
    <section aria-labelledby="standings-title" className={embedded ? "min-w-0" : "mx-auto mt-8 max-w-page px-4"}>
      <div className={`flex items-center justify-between gap-2 ${embedded ? "" : "lg:max-w-3xl"}`}>
        <h2 id="standings-title" className="text-h2 font-bold">
          팀 순위
          {asOf && <span className="ml-2 text-sub font-medium text-ink-3">{asOf}</span>}
        </h2>
        <Link href="/teams" className="focus-ring link-shortcut shrink-0 px-1 text-sub">
          전체 순위 <IconChevronRight size={16} />
        </Link>
      </div>
      <div className={`surface-card tabular mt-3 overflow-hidden rounded-container ${embedded ? "" : "lg:max-w-3xl"}`}>
        <div className={`grid ${cols} items-center gap-x-2 border-b border-line px-3 py-1 text-caption font-medium text-ink-3`}>
          <span className="text-center">순위</span>
          <span>팀</span>
          <span className="text-right">승-패</span>
          <span className={`text-right ${gbCell}`}>승차</span>
          {hasOdds && (
            <span className="flex items-center justify-end whitespace-nowrap">
              PO 확률
              <InfoLink term="playoffOdds" />
            </span>
          )}
        </div>
        <ol>
          {rows.map((r, i) => {
            const t = teams[r.teamCode];
            const color = t?.color ?? FALLBACK_TEAM_COLOR;
            // 6번째 줄과 7번째 줄 사이에만 점선 (공동 순위가 있어도 한 번)
            const cut = i === PLAYOFF_LINE;
            return (
              <li
                key={r.teamCode}
                className={`grid min-h-12 ${cols} items-center gap-x-2 px-3 py-1 ${cut ? "border-t-2 border-dashed border-line" : "border-t border-line first:border-t-0"}`}
              >
                <span className={`text-center text-body ${r.rank <= PLAYOFF_LINE ? "font-bold text-ink" : "font-semibold text-ink-3"}`}>{r.rank}</span>
                <span className="flex min-w-0 items-center gap-2">
                  <TeamLogo logoUrl={t?.logoUrl ?? null} shortName={t?.shortName ?? r.teamCode} color={color} size={24} />
                  {/* 폰은 연승·연패를 이름 아래로 (이름이 잘리지 않게) */}
                  <span className="flex min-w-0 flex-col sm:flex-row sm:items-center sm:gap-2">
                    <TeamLink code={r.teamCode} season={seasonCode} place="home_standings" className="hit-y min-w-0 truncate text-body font-semibold leading-tight text-ink">
                      {t?.shortName ?? r.teamCode}
                    </TeamLink>
                    <StreakText streak={r.streak ?? undefined} />
                  </span>
                </span>
                <span className="text-right text-body font-semibold text-ink">
                  {r.wins}-{r.losses}
                </span>
                <span className={`text-right text-sub text-ink-2 ${gbCell}`}>{gamesBehindLabel(r.gamesBehind)}</span>
                {hasOdds && (
                  <span className="text-right text-sub font-semibold text-ink">
                    {r.odds ? oddsText(r.odds.top6, r.odds.sure) : "–"}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
