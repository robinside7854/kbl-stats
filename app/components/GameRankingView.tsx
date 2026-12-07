"use client";
// 54-0 주간 순위 (2026-10-05 /game/ranking 화면 → 2026-12-07 54-0 화면 아래 접힌 줄 GameRankingFold): 이번 주 / 지난주 칩 → 순위 줄(순위·닉네임 배지·승패·다섯 명·라인업 보기).
// 순위 = 회원마다 그 주 가장 좋은 판 하나, 닉네임을 정한 회원만, 서버가 다시 계산해 맞춘 기록만 (lib/server/members weeklyGameRanking).
// 줄마다 다섯 명 미니 카드(사진·종합 등급·이름·시즌·팀, 2026-10-07 사용자 요청) — 라인업 주소를 54-0 후보 풀(/game/pool.json, 게임과 같은 파일)로 풀어서.
// 풀을 받기 전·못 받으면 이름 글자만. 카드를 누르면 그 선수 그 시즌 페이지.
// 주소 ?week=last. GA4: filter_change screen=game_ranking filter=week
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { enabledLoginProviders, weekRangeLabel, type GameRanking, type RankingWeek } from "@/lib/account";
import { decodeLineupParam, findCandidateTeam, GAME_SEASON_GAMES, type GameCandidate, type GamePool, type GameTeam } from "@/lib/game";
import { FALLBACK_TEAM_COLOR } from "@/lib/teams";
import type { AccountTeam } from "./AccountView";
import { fetchGameRanking } from "./account-client";
import ChipRow from "./ChipRow";
import GradeChip from "./GameGradeChip";
import MemberBadge from "./MemberBadge";
import PlayerAvatar from "./PlayerAvatar";
import Skeleton from "./Skeleton";
import { IconChevronRight } from "./icons";
import { trackEvent, trackFilters } from "./track";
import { useMedia } from "./useMedia";
import { useThemeColors, type ThemeColors } from "./useThemeColors";

type Pick = { c: GameCandidate; team: GameTeam | null };

/** 54-0 후보 풀 — 순위가 있을 때만 한 번 받는다 (게임 화면과 같은 파일이라 브라우저 캐시를 같이 쓴다) */
function useGamePool(need: boolean): GamePool | null {
  const [pool, setPool] = useState<GamePool | null>(null);
  useEffect(() => {
    if (!need || pool) return;
    let alive = true;
    fetch("/game/pool.json")
      .then((r) => (r.ok ? (r.json() as Promise<GamePool>) : null))
      .then((p) => alive && p && setPool(p))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [need, pool]);
  return pool;
}

function LineupCards({ picks, colors, wide }: { picks: Pick[]; colors: ThemeColors; wide: boolean }) {
  return (
    <ul className="mt-2 grid grid-cols-5 gap-1.5 sm:gap-2">
      {picks.map(({ c, team }) => {
        const color = team?.color ?? FALLBACK_TEAM_COLOR;
        return (
          <li key={`${c.id}:${c.seasonCode}`} className="min-w-0">
            <Link
              href={`/player/${c.id}?season=${c.seasonCode}`}
              className="focus-ring block overflow-hidden rounded-card border border-line bg-surface transition-colors duration-200 hover:bg-surface-2"
            >
              <span className="relative flex h-[72px] items-end justify-center overflow-hidden sm:h-[104px]" style={{ background: color.primary }}>
                <PlayerAvatar photoUrl={c.photoUrl} nameKo={c.nameKo} color={color} variant="portrait" size={wide ? 100 : 68} />
              </span>
              <span className="block px-1 pb-1 pt-0.5 text-center">
                <span className="block truncate text-caption font-bold text-ink">{c.nameKo}</span>
                {/* 등급은 사진 위가 아니라 시즌 줄 앞에 (2026-12-07 사용자: 사진 모서리 칩이 얼굴을 가림) */}
                <span className="flex min-w-0 items-center justify-center gap-1 text-caption text-ink-3 tabular">
                  <GradeChip score={c.score} color={color} colors={colors} />
                  <span className="truncate">
                    {c.season}
                    {wide && team?.name ? ` · ${team.name}` : ""}
                  </span>
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default function GameRankingView({ teams }: { teams: AccountTeam[] }) {
  const [week, setWeek] = useState<RankingWeek>("this");
  const [data, setData] = useState<Partial<Record<RankingWeek, GameRanking | "error">>>({});
  const teamOf = useMemo(() => new Map(teams.map((t) => [t.teamCode, t])), [teams]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("week") === "last") setWeek("last");
  }, []);

  useEffect(() => {
    if (data[week]) return;
    let alive = true;
    void fetchGameRanking(week).then((r) => alive && setData((d) => ({ ...d, [week]: r ?? "error" })));
    return () => {
      alive = false;
    };
  }, [week, data]);

  function choose(next: RankingWeek) {
    setWeek(next);
    trackFilters("game_ranking", { week: next });
    const url = new URL(window.location.href);
    if (next === "last") url.searchParams.set("week", "last");
    else url.searchParams.delete("week");
    window.history.replaceState(null, "", url);
  }

  const cur = data[week];
  const loginOn = enabledLoginProviders().length > 0;
  const colors = useThemeColors();
  const wide = useMedia("(min-width: 640px)");
  const pool = useGamePool(!!cur && cur !== "error" && cur.rows.length > 0);
  const picksOf = (lineup: string): Pick[] | null => {
    const players = pool ? decodeLineupParam(pool, lineup) : null;
    return players ? players.map((c) => ({ c, team: findCandidateTeam(pool!, c) })) : null;
  };

  return (
    <div>
      <p className="mt-0.5 text-sub text-ink-3">
        한 주는 월요일 0시부터 일요일 밤까지예요{cur && cur !== "error" ? ` (${weekRangeLabel(new Date(cur.from))})` : ""}.
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <ChipRow
          label="주"
          chips={[
            { value: "this", label: "이번 주" },
            { value: "last", label: "지난주" },
          ]}
          value={week}
          onChange={choose}
        />
        <span className="flex flex-wrap items-center gap-x-3">
          <Link href="/game" className="focus-ring link-shortcut">
            54-0 하러 가기
            <IconChevronRight size={16} />
          </Link>
        </span>
      </div>

      <section aria-label="순위" className="surface-card mt-3 rounded-container p-2">
        {!loginOn ? (
          <p className="p-3 text-body text-ink-2">로그인 기능을 준비 중이라 순위를 아직 모으지 않아요.</p>
        ) : !cur ? (
          <Skeleton className="h-64 w-full rounded-card" />
        ) : cur === "error" ? (
          <p className="p-3 text-body text-ink-2">순위를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>
        ) : cur.rows.length === 0 ? (
          <div className="p-3">
            <p className="text-body text-ink-2">
              {week === "this" ? "이번 주 기록이 아직 없어요. 첫 1위에 도전해 보세요." : "지난주에는 순위에 오른 기록이 없어요."}
            </p>
            {week === "this" && (
              <Link href="/game" className="link-shortcut">
                54-0 하러 가기 <IconChevronRight size={16} />
              </Link>
            )}
          </div>
        ) : (
          <ol className="divide-y divide-line">
            {cur.rows.map((r) => {
              const t = r.teamCode ? teamOf.get(r.teamCode) : undefined;
              const perfect = r.wins === GAME_SEASON_GAMES;
              const picks = picksOf(r.lineup);
              return (
                <li key={r.rank} className="px-2 py-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-body">
                        <span className={`w-6 shrink-0 text-right tabular ${r.rank <= 3 ? "text-body font-black text-ink" : "text-sub font-bold text-ink-3"}`}>{r.rank}</span>
                        <MemberBadge nickname={r.nickname} teamColor={t?.color} teamName={t?.name} />
                      </span>
                      <span className="shrink-0 text-body font-black tabular text-ink">
                        {perfect ? (
                          <span className="rounded-control px-1.5 py-0.5" style={{ background: "var(--grade-s)", color: "var(--grade-s-ink)" }}>
                            54-0
                          </span>
                        ) : (
                          `${r.wins}승 ${GAME_SEASON_GAMES - r.wins}패`
                        )}
                      </span>
                    </div>
                    {picks ? <LineupCards picks={picks} colors={colors} wide={wide} /> : <p className="mt-1 text-caption text-ink-2">{r.names.join(" · ")}</p>}
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-caption text-ink-3">
                      <span className="tabular">
                        전력 {r.rating} · 라인업 {r.plays}개
                      </span>
                      <Link href={`/game?l=${encodeURIComponent(r.lineup)}`} className="focus-ring link-shortcut">
                        라인업 보기
                        <IconChevronRight size={16} />
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
      {loginOn && cur && cur !== "error" && cur.members > cur.rows.length && (
        <p className="mt-2 text-sub text-ink-3 tabular">참여 {cur.members.toLocaleString("ko-KR")}명 중 상위 {cur.rows.length}명</p>
      )}
      <ul className="mt-3 space-y-1 text-caption text-ink-3">
        <li>로그인하고 닉네임을 정한 회원만 순위에 올라요. 회원마다 그 주 가장 좋은 판 하나만 세요.</li>
        <li>승수가 같으면 팀 전력이 높은 쪽, 그것도 같으면 먼저 달성한 쪽이 위예요. 순위는 1분마다 새로 세요.</li>
      </ul>
    </div>
  );
}

/** 54-0 화면 아래 접힌 주간 순위 (2026-12-07: 따로 있던 /game/ranking 화면을 합침). 펼칠 때 순위를 받는다. 주소 #ranking 이면 펼친 채로 */
export function GameRankingFold({ teams }: { teams: AccountTeam[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const sync = () => {
      if (window.location.hash !== "#ranking") return;
      setOpen(true);
      window.requestAnimationFrame(() => document.getElementById("ranking")?.scrollIntoView({ block: "start" }));
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  if (enabledLoginProviders().length === 0) return null;
  return (
    <section id="ranking" aria-labelledby="ranking-title" className="mx-auto max-w-5xl scroll-mt-4 px-4 pb-6 pt-3">
      <div className="surface-card rounded-container">
        <h2 id="ranking-title">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => {
              setOpen((v) => !v);
              trackFilters("game", { ranking: open ? "close" : "open" });
            }}
            className="focus-ring flex h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-container px-4 text-body font-bold text-ink"
          >
            주간 순위
            <IconChevronRight size={20} className={`text-ink-3 ${open ? "-rotate-90" : "rotate-90"}`} />
          </button>
        </h2>
        {open && (
          <div className="border-t border-line px-4 pb-4 pt-3">
            <GameRankingView teams={teams} />
          </div>
        )}
      </div>
    </section>
  );
}
