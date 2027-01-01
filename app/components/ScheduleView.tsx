"use client";
// 시즌 경기 일정 (2026-10-03 사용자: 날짜별 경기 일정·박스스코어, 메뉴 "일정" — 비교 탭 자리).
// 월 칩 → 그 달 날짜별 경기 카드(GameCard). 끝난 경기는 점수·수훈 선수, "박스스코어 보기"를 누르면 그 날짜 박스스코어 파일
// /games/{시즌}/{날짜}.json(scripts/build-games.ts, 우리 정적 파일)을 받아 팝업으로 보인다.
// 처음 달 = 주소 ?date= 또는 ?month=, 없으면 오늘(한국 날짜)이 든 달(lib/games pickMonth). 오늘·그 날짜로 스크롤.
// GA4: filter_change screen=schedule filter=month, boxscore_open place=schedule.
// 내 응원팀만 (2026-10-06 사용자 요청): 로그인한 회원은 응원팀(여러 팀) 경기만 보는 게 기본, "전체"로 바꿀 수 있다(고른 것은 이 브라우저에 기억).
//   응원팀을 안 골랐으면 고르러 가는 안내, 로그인 안 했으면 "로그인하면 우리 팀 경기만 볼 수 있다" 안내(로그인이 꺼진 빌드는 둘 다 없음).
//   GA4: filter_change screen=schedule filter=scope value=mine|all, login_prompt_click place=schedule.
// 지난 경기 접기 (2026-10-09 사용자: 모바일 세로 스크롤이 너무 길다): 오늘 이전 경기일은 최근 2일만 보이고 그 전은
//   "지난 경기 N일 더 보기"로 접는다(lib/games splitPastDays). ?date= 로 접힌 날을 가리키면 펼친다. GA4: filter_change screen=schedule filter=past value=open. 2026-12-07: 앞으로의 경기도 5일만 먼저(splitFutureDays, "다음 경기 N일 더 보기" — filter=future value=open), 달 고르기는 ‹ 12월 › 한 줄(MonthStepper).
// 달력 띠 (2026-10-14 스포츠 앱 비교 2번): 달 칩 아래 그 달 날짜 칸(CalendarStrip, lib/games monthCalendar) — 누르면 그날로 내려간다.
//   GA4: filter_change screen=schedule filter=calendar value=mine|all(그때 보기 범위).
import { useEffect, useMemo, useState } from "react";
import type { GameBoxRow, SeasonGame } from "@/lib/types";
import { gameDayLabel, gamesOfTeams, groupByDate, splitFutureDays, splitPastDays, initialScheduleScope, monthCalendar, monthLabel, monthsOf, pickMonth, type MatchupEdge, type ScheduleScope, type SeasonProgress, type Standout } from "@/lib/games";
import { enabledLoginProviders } from "@/lib/account";
import Link from "next/link";
import Segmented from "./Segmented";
import { IconChevronDown, IconChevronLeft, IconChevronRight } from "./icons";
import { useMember } from "./useLikes";
import { kstDateString } from "@/lib/home";
import GameCard, { type DayBox, type GameTeamInfo } from "./GameCard";
import SeasonProgressBar from "./SeasonProgressBar";
import CalendarStrip from "./CalendarStrip";
import SeasonHubHeader from "./SeasonHubHeader";
import { trackEvent, trackFilters } from "./track";

const SCOPE_KEY = "kbl-stats:schedule-scope:v1";
function readScope(): string | null {
  try {
    return window.localStorage.getItem(SCOPE_KEY);
  } catch {
    return null;
  }
}
function saveScope(v: ScheduleScope) {
  try {
    window.localStorage.setItem(SCOPE_KEY, v);
  } catch {
    // 저장 못 해도 이번 방문은 그대로
  }
}

export interface ScheduleGame extends SeasonGame {
  /** 박스스코어 파일이 있는 경기 */
  hasBox: boolean;
  stars: { away: Standout[]; home: Standout[] } | null;
}

interface Props {
  seasonCode: number;
  seasonShort: string;
  /** 선수가 있는 최신 시즌인지 — 머리말 제목 "이번 시즌" / "25-26 시즌" (2026-12-07) */
  current?: boolean;
  games: ScheduleGame[];
  teams: Record<string, GameTeamInfo>;
  /** 서버가 고른 처음 달 (정적 HTML) — 브라우저가 오늘 날짜로 다시 고른다 */
  initialMonth: string | null;
  /** 탭 아래 첫 문장 (lib/lead scheduleLead) */
  lead?: string | null;
  /** 정규시즌 진행률 (lib/games seasonProgress) */
  progress: SeasonProgress | null;
  /** 아직 안 한 경기 gmkey → 관전 포인트 (lib/games, 진행 중 시즌만) */
  matchups?: Record<string, MatchupEdge>;
}

const dayCache = new Map<string, Promise<Record<string, DayBox> | null>>();
function loadDay(seasonCode: number, date: string) {
  const key = `${seasonCode}/${date}`;
  let p = dayCache.get(key);
  if (!p) {
    p = fetch(`/games/${key}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, DayBox>>) : null))
      .catch(() => null);
    dayCache.set(key, p);
  }
  return p;
}

/** PC 날짜 묶음이 차지할 칸 수·안쪽 칸 수 (경기 수 1·2·3+). Tailwind 가 찾을 수 있게 글자 그대로 적는다 */
const DAY_SPAN: Record<number, string> = { 0: "", 1: "xl:col-span-1", 2: "xl:col-span-2", 3: "xl:col-span-3" };
const DAY_COLS: Record<number, string> = { 0: "", 1: "xl:grid-cols-1", 2: "xl:grid-cols-2", 3: "xl:grid-cols-3" };

export default function ScheduleView({ seasonCode, seasonShort, current = true, games, teams, initialMonth, lead = null, progress, matchups = {} }: Props) {
  const months = useMemo(() => monthsOf(games), [games]);
  const [month, setMonth] = useState<string | null>(initialMonth);
  const [today, setToday] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const member = useMember();
  const [loginOn, setLoginOn] = useState(false);
  useEffect(() => setLoginOn(enabledLoginProviders().length > 0), []);
  const myCodes = useMemo(() => member?.teamCodes ?? [], [member]);
  const myGames = useMemo(() => gamesOfTeams(games, myCodes), [games, myCodes]);
  const [scope, setScope] = useState<ScheduleScope>("all");
  useEffect(() => {
    if (member === undefined) return;
    setScope(initialScheduleScope(readScope(), myGames.length > 0));
  }, [member, myGames.length]);
  const mine = scope === "mine" && myGames.length > 0;
  const teamNames = myCodes.map((c) => teams[c]?.shortName).filter(Boolean).join(" · ");

  useEffect(() => {
    const t = kstDateString(new Date());
    setToday(t);
    const qs = new URLSearchParams(window.location.search);
    const date = qs.get("date");
    const m = qs.get("month");
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && months.includes(date.slice(0, 7))) {
      setMonth(date.slice(0, 7));
      setTarget(date);
    } else if (m && months.includes(m)) {
      setMonth(m);
    } else {
      const pm = pickMonth(months, t);
      setMonth(pm);
      if (pm === t.slice(0, 7)) setTarget(t);
    }
  }, [months]);

  const shown = mine ? myGames : games;
  const days = useMemo(() => groupByDate(shown.filter((g) => g.date.slice(0, 7) === month)), [shown, month]);
  const calendar = useMemo(() => (month ? monthCalendar(month, shown, mine ? myCodes : []) : []), [month, shown, mine, myCodes]);
  // 지난 경기 접기 — 달·범위를 바꾸면 다시 접는다
  const [pastOpen, setPastOpen] = useState(false);
  useEffect(() => setPastOpen(false), [month, scope]);
  const split = useMemo(() => splitPastDays(days, today), [days, today]);
  // 앞으로의 경기도 가까운 5일만 먼저 (2026-12-07) — 달·범위를 바꾸면 다시 접는다
  const [futureOpen, setFutureOpen] = useState(false);
  useEffect(() => setFutureOpen(false), [month, scope]);
  const futureSplit = useMemo(() => splitFutureDays(days, today), [days, today]);
  const futureHidden = futureOpen ? [] : futureSplit.hidden;
  const visibleDays = (pastOpen ? days : split.visible).filter((d) => !futureHidden.includes(d));
  const hiddenGames = split.hidden.reduce((n, d) => n + d.games.length, 0);
  const futureHiddenGames = futureHidden.reduce((n, d) => n + d.games.length, 0);

  // 고른 날짜(없으면 오늘 이후 첫 경기일)로 스크롤
  useEffect(() => {
    if (!target) return;
    const first = days.find((d) => d.date >= target) ?? days[days.length - 1];
    if (!first) return;
    // 접힌 날을 가리키면 펼친 뒤 다음 그리기에서 스크롤
    if (!pastOpen && split.hidden.some((d) => d.date === first.date)) {
      setPastOpen(true);
      return;
    }
    if (!futureOpen && futureSplit.hidden.some((d) => d.date === first.date)) {
      setFutureOpen(true);
      return;
    }
    document.getElementById(`d-${first.date}`)?.scrollIntoView({ block: "start" });
    setTarget(null);
  }, [target, days, pastOpen, split, futureOpen, futureSplit]);

  function changeScope(v: ScheduleScope) {
    trackFilters("schedule", { scope: v });
    saveScope(v);
    setScope(v);
  }

  function pickDay(date: string) {
    trackFilters("schedule", { calendar: mine ? "mine" : "all" });
    window.history.replaceState(null, "", `${window.location.pathname}?date=${date}`);
    setTarget(date);
  }

  function changeMonth(m: string) {
    trackFilters("schedule", { month: m });
    setMonth(m);
    window.history.replaceState(null, "", `${window.location.pathname}?month=${m}`);
  }

  return (
    <main className="mx-auto max-w-page px-4 pb-6 pt-5">
      {/* 머리말·탭은 "이번 시즌" 메뉴 공용 (2026-12-07) */}
      <SeasonHubHeader tab="schedule" seasonCode={seasonCode} seasonShort={seasonShort} current={current} scope={`${seasonShort} KBL 정규시즌 경기 일정`} topic="KBL 경기 일정·결과" lead={lead} />
      {progress && <SeasonProgressBar progress={progress} className="mt-3 max-w-md" />}
      {months.length === 0 ? (
        <p className="surface-card mt-4 rounded-container p-4 text-sub text-ink-3">이 시즌 경기 일정이 없습니다</p>
      ) : (
        <>
          {loginOn && member && myGames.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
              <Segmented
                label="보기 범위"
                options={[
                  { value: "mine", label: "내 응원팀" },
                  { value: "all", label: "전체 일정" },
                ]}
                value={scope}
                onChange={changeScope}
              />
              {mine && teamNames && <span className="text-sub text-ink-3">{teamNames} · {myGames.length}경기</span>}
            </div>
          )}
          {loginOn && member && myGames.length === 0 && (
            <p className="mt-4 text-sub text-ink-2">
              {myCodes.length === 0 ? "응원팀을 고르면 우리 팀 경기만 모아 볼 수 있어요. " : "이 시즌엔 응원팀 경기가 없어요. "}
              {myCodes.length === 0 && (
                <Link href="/me" className="focus-ring link-shortcut">
                  응원팀 고르기
                  <IconChevronRight size={16} aria-hidden />
                </Link>
              )}
            </p>
          )}
          {loginOn && member === null && (
            <p className="surface-card mt-4 flex flex-wrap items-center gap-x-2 rounded-card px-3 py-2 text-sub text-ink-2">
              로그인하고 응원팀을 고르면 우리 팀 경기만 모아 볼 수 있어요.
              <Link href="/me" className="focus-ring link-shortcut" onClick={() => trackEvent("login_prompt_click", { place: "schedule" })}>
                로그인하기
                <IconChevronRight size={16} aria-hidden />
              </Link>
            </p>
          )}
          {/* 달 고르기: 칩 10개 줄 대신 ‹ 12월 › 한 줄 (2026-12-07) */}
          <MonthStepper months={months} month={month ?? months[0]} onChange={changeMonth} />
          <CalendarStrip days={calendar} teams={teams} today={today} mine={mine} onPick={pickDay} className="mt-3" />
          {days.length === 0 && mine && (
            <p className="surface-card mt-4 rounded-container p-4 text-sub text-ink-3">
              이 달엔 응원팀 경기가 없어요.{" "}
              <button type="button" onClick={() => changeScope("all")} className="focus-ring link-shortcut cursor-pointer">
                전체 일정 보기
              </button>
            </p>
          )}
          {/* PC(1280px 이상): 날짜 묶음을 3칸 격자에 경기 수만큼 칸을 차지해 이어 붙인다 — 1~2경기 날의 오른쪽 빈칸을 다음 날이 채움 (2026-10-06 사용자) */}
          {!pastOpen && split.hidden.length > 0 && (
            <button
              type="button"
              onClick={() => {
                trackFilters("schedule", { past: "open" });
                setPastOpen(true);
              }}
              aria-expanded={false}
              className="focus-ring mt-4 flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-control border border-line bg-surface text-sub font-semibold text-ink-2 transition-colors duration-200 hover:bg-surface-2"
            >
              지난 경기 {split.hidden.length}일 더 보기
              <span className="font-normal text-ink-3">· {hiddenGames}경기</span>
              <IconChevronDown size={16} />
            </button>
          )}
          <div className="xl:grid xl:grid-cols-3 xl:items-start xl:gap-x-3">
          {visibleDays.map((d) => (
            <section key={d.date} id={`d-${d.date}`} aria-labelledby={`h-${d.date}`} className={`mt-5 min-w-0 scroll-mt-4 ${DAY_SPAN[Math.min(d.games.length, 3)]}`}>
              <h2 id={`h-${d.date}`} className="flex items-center gap-2 text-body font-bold text-ink">
                {gameDayLabel(d.date)}
                {today === d.date && (
                  <span className="rounded-control bg-ink px-1.5 py-0.5 text-caption font-bold text-bg">오늘</span>
                )}
                <span className="text-sub font-medium text-ink-3">{d.games.length}경기</span>
              </h2>
              <ul className={`mt-2 grid items-start gap-3 md:grid-cols-2 ${DAY_COLS[Math.min(d.games.length, 3)]}`}>
                {d.games.map((g) => (
                  <li key={g.gmkey}>
                    <GameCard
                      game={g}
                      seasonCode={seasonCode}
                      teams={teams}
                      stars={g.stars}
                      loadBox={g.hasBox ? async () => (await loadDay(seasonCode, g.date))?.[g.gmkey] ?? null : undefined}
                      place="schedule"
                      matchup={matchups[g.gmkey] ?? null}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          </div>
          {futureHidden.length > 0 && (
            <button
              type="button"
              onClick={() => {
                trackFilters("schedule", { future: "open" });
                setFutureOpen(true);
              }}
              aria-expanded={false}
              className="focus-ring mt-4 flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-control border border-line bg-surface text-sub font-semibold text-ink-2 transition-colors duration-200 hover:bg-surface-2"
            >
              다음 경기 {futureHidden.length}일 더 보기
              <span className="font-normal text-ink-3">· {futureHiddenGames}경기</span>
              <IconChevronDown size={16} />
            </button>
          )}
        </>
      )}
    </main>
  );
}

/** ‹ 12월 › — 경기가 있는 달만, 양 끝에서는 버튼이 꺼진다 */
function MonthStepper({ months, month, onChange }: { months: string[]; month: string; onChange: (m: string) => void }) {
  const i = months.indexOf(month);
  const prev = i > 0 ? months[i - 1] : null;
  const next = i >= 0 && i < months.length - 1 ? months[i + 1] : null;
  const btn = "focus-ring flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-control border border-line bg-surface text-ink transition-colors duration-200 hover:bg-surface-2 disabled:cursor-default disabled:text-ink-3 disabled:hover:bg-surface";
  return (
    <div className="mt-4 flex items-center gap-2" role="group" aria-label="달 고르기">
      <button type="button" className={btn} disabled={!prev} onClick={() => prev && onChange(prev)} aria-label={prev ? `${monthLabel(prev)}로` : "이전 달 없음"}>
        <IconChevronLeft size={20} />
      </button>
      <span className="tabular min-w-[5.5rem] text-center text-h2 font-bold text-ink" aria-live="polite">
        {monthLabel(month)}
      </span>
      <button type="button" className={btn} disabled={!next} onClick={() => next && onChange(next)} aria-label={next ? `${monthLabel(next)}로` : "다음 달 없음"}>
        <IconChevronRight size={20} />
      </button>
    </div>
  );
}
