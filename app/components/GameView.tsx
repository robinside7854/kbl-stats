"use client";
// 54-0 게임 화면 (규칙·점수는 lib/game.ts — 여기서는 계산하지 않고 부르기만).
// 순서: 주전 다섯 칸(가드 2·포워드 2·센터 1) → 슬롯머신 두 대(왼쪽 시즌 하나 · 오른쪽 팀 3개, 버튼 하나로 같이 돌고 왼쪽이 먼저 멈춤)
//   → 세 팀 후보 중 한 명 고르기(그 시즌 기록, 득점순 — 등급·점수는 안 보임) → 다섯 번 → 농구 코트 위 5명 + 54경기 결과·기록.
// 결과는 주소 ?l= 로 남기고, 공유는 결과마다 주소 /game/r/{라인업}(미리보기 그림 = 그 결과, lib/game-share)으로.
// 결과 맨 위에 공유 권유 칸(ShareCta, 2026-10-27 — 완주 1,951판 중 공유 0.5%), 이미지 저장은 사본(useCardSave, 사진·로고는 우리 주소 중계 — 2026-10-28).
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { gameResultPath, lineupToSlug, shareCta, shareText, recordLabel } from "@/lib/game-share";
import { PlayerLink, TeamLink } from "./EntityLinks";
import {
  canPick, decodeLineupParam, emptyLineup, encodeLineupParam, foreignCount, GAME_FOREIGN_MAX, GAME_ROUNDS, GAME_SEASON_GAMES,
  GAME_SLOTS, isLineupFull, lineupTotals, openSlotsFor, pickBlockReason, placePick, respinEra, respinTeam, resultVerdict,
  simulateSeason, findCandidateTeam, SLOT_LABELS, spin, teamOfCandidate, teamsOf, GAME_SPIN_TEAMS, filterByPositionChip, sortCandidatesBy, POSITION_CHIPS, SORT_COLUMNS, nextSort, schoolChemistryComment, CHEM_SCHOOL_MIN, CHEM_SCHOOL_BONUS, CHEM_PRIME_MIN, CHEM_PRIME_BONUS, CHEM_CHAMP_PER, BALL_FREE_PTS, BALL_PER_10, BALL_MAX, GLUE_BONUS, GLUE_OFFENSE_MAX, GLUE_ROLE_MIN, type LineupBonus, type PositionChip, type SortDir, type SortKey, type SortStat, type GameCandidate, type GamePool, type GameTeam, type Lineup,
  type SeasonResult, type Spin,
} from "@/lib/game";
import { RADAR_AXES, RADAR_AXIS_LABELS } from "@/lib/metrics";
import { playerHref } from "@/lib/cardview";
import { positionLabel } from "@/lib/roster";
import { FALLBACK_TEAM_COLOR } from "@/lib/teams";
import type { TeamColor } from "@/lib/types";
import { teamShortLabel } from "@/lib/images";
import ChipRow from "./ChipRow";
import { IconChevronDown, IconChevronUp, IconLink, IconShare } from "./icons";
import InfoLink from "./InfoLink";
import GradeChip from "./GameGradeChip";
import { COURT_SPOTS, CourtLines } from "./HalfCourt";
import PlayerAvatar from "./PlayerAvatar";
import Skeleton from "./Skeleton";
import TeamLogo from "./TeamLogo";
import { useCardSave } from "./useCardSave";
import { ExportImages } from "./useOfficialImage";
import { trackEvent, trackFilters } from "./track";
import { enabledLoginProviders, weekTopPercent, type GamePlayStats } from "@/lib/account";
import { simulatePlayoffs, type PlayoffResult } from "@/lib/game-playoffs";
import { deltaText, projectLineup } from "@/lib/game-projection";
import { decodeProgress, encodeProgress, GAME_PROGRESS_KEY, type LastPick } from "@/lib/game-progress";
import GamePlayoffs, { type PlayoffPhase } from "./GamePlayoffs";
import { GameRankLine, GameStatsStrip } from "./GameStatsStrip";
import { fetchGameStats, postGamePlay } from "./game-stats-client";

import { hasSignedInHint, saveGameRecord, type GameSaveResult } from "./account-client";
import { useThemeColors, type ThemeColors } from "./useThemeColors";

/** 처음 보여 줄 후보 수 (나머지는 "더 보기") — 팀 3개라 후보가 보통 25~30명 */
const CANDIDATES_VISIBLE = 10;
/** 릴이 멈추는 시각 (ms) — 왼쪽(시즌)이 먼저, 오른쪽(팀)이 나중. 동작 줄이기 설정이면 바로 멈춘다 */
const ERA_STOP_MS = 800;
const TEAM_STOP_MS = 1300;
const TICK_MS = 70;

/** 기록 다섯 개 (후보 줄·결과 표 공용) */
const STAT_COLS = [
  { key: "ppg", label: "득점" },
  { key: "rpg", label: "리바" },
  { key: "apg", label: "어시" },
  { key: "spg", label: "스틸" },
  { key: "bpg", label: "블록" },
] as const;

/** 하던 게임 저장 칸 (이 탭을 닫기 전까지만). 저장소를 못 쓰는 브라우저에서는 예전처럼 기억하지 않는다 */
function readProgress(): string | null {
  try {
    return window.sessionStorage.getItem(GAME_PROGRESS_KEY);
  } catch {
    return null;
  }
}
function writeProgress(v: string | null) {
  try {
    if (v) window.sessionStorage.setItem(GAME_PROGRESS_KEY, v);
    else window.sessionStorage.removeItem(GAME_PROGRESS_KEY);
  } catch {
    // 저장 못 해도 게임은 그대로
  }
}

/** 뽑은 선수 + 그 팀 (칸·결과 그림용) */
interface Picked {
  c: GameCandidate;
  team: GameTeam;
}

/** sharedLineup: 결과 공유 페이지(/game/r/…)가 넘기는 라인업(?l= 형식) */
export default function GameView({ sharedLineup }: { sharedLineup?: string } = {}) {
  const router = useRouter();
  const colors = useThemeColors();
  const [pool, setPool] = useState<GamePool | null>(null);
  const [loadError, setLoadError] = useState(false);
  /** "다시 불러오기"를 누른 횟수 */
  const [loadTry, setLoadTry] = useState(0);
  const [lineup, setLineup] = useState<Lineup>(emptyLineup);
  const [teams, setTeams] = useState<(GameTeam | null)[]>(() => GAME_SLOTS.map(() => null));
  /** 정해진 슬롯 (릴이 다 멈춘 뒤) */
  const [current, setCurrent] = useState<Spin | null>(null);
  /** 이미 정해졌지만 아직 안 고른 슬롯 — 릴이 도는 동안에도 저장해 새로고침으로 다시 뽑지 못하게 */
  const [pending, setPending] = useState<Spin | null>(null);
  /** 방금 뽑은 선수 (다음 슬롯을 돌리기 전까지 취소할 수 있다) */
  const [last, setLast] = useState<LastPick | null>(null);
  /** 다섯 명을 다 뽑고 "결과 보기"를 눌렀는가 — 마지막 선수도 취소할 수 있게 바로 넘어가지 않는다 */
  const [finished, setFinished] = useState(false);
  const [resumed, setResumed] = useState(false);
  /** 릴에 지금 보이는 값 — 왼쪽 시즌, 오른쪽 팀 3개 */
  const [reelEra, setReelEra] = useState<number | null>(null);
  const [reelTeam, setReelTeam] = useState<Spin | null>(null);
  const [eraSpinning, setEraSpinning] = useState(false);
  const [teamSpinning, setTeamSpinning] = useState(false);
  const [tick, setTick] = useState(0);
  const [teamSkip, setTeamSkip] = useState(true);
  const [eraSkip, setEraSkip] = useState(true);
  const [choosing, setChoosing] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  /** 후보 정렬 (다음 슬롯에도 유지) — 포지션 칩은 슬롯마다 "전체"로 돌아간다(CandidateList 안 상태) */
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "ppg", dir: "desc" });
  const [shared, setShared] = useState<Picked[] | null>(null);
  const [copied, setCopied] = useState(false);
  // 기기 공유 창이 있는 브라우저(주로 폰)만 "결과 공유하기" + "링크 복사" 둘 다, 없으면 "링크 복사" 하나
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === "function"), []);
  /** 내 기록 저장 (로그인한 사람만, 2026-10-04) — off: 로그인 기능이 꺼진 빌드·공유 결과 */
  const [recordStatus, setRecordStatus] = useState<GameSaveResult | "saving" | "off">("off");
  /** 게임 방법 상자 — 처음엔 접어 두고 "게임 방법 보기" 버튼만 (2026-10-04 사용자 요청) */
  const [rulesOpen, setRulesOpen] = useState(false);
  // 플레이 수·최고 기록 (2026-11-08) — 로그인 기능(DB)이 켜진 빌드만
  const [stats, setStats] = useState<GamePlayStats | null>(null);
  const [poPhase, setPoPhase] = useState<PlayoffPhase>("idle");
  const timer = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/game/pool.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((p: GamePool) => {
        if (!alive) return;
        setPool(p);
        fetchGameStats().then((st) => alive && st && setStats(st));
        // 공유 주소로 들어오면 그 라인업 결과를 바로
        const players = decodeLineupParam(p, sharedLineup ?? new URLSearchParams(window.location.search).get("l"));
        if (players) setShared(players.map((c) => ({ c, team: findTeam(p, c) })));
        else if (!sharedLineup) resume(p);
      })
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
      if (timer.current) window.clearInterval(timer.current);
    };
    // sharedLineup 은 페이지가 정한 값이라 바뀌지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadTry]);

  /** 하던 게임이 있으면 그대로 되살린다 */
  function resume(p: GamePool): boolean {
    const g = decodeProgress(p, readProgress());
    if (!g) return false;
    const shown = g.spin ?? g.last?.spin ?? null;
    setLineup(g.lineup);
    setTeams(g.lineup.map((c) => (c ? findTeam(p, c) : null)));
    setCurrent(g.spin);
    setPending(g.spin);
    setLast(g.last);
    setReelEra(shown?.era ?? null);
    setReelTeam(shown);
    setTeamSkip(g.teamSkip);
    setEraSkip(g.eraSkip);
    setResumed(true);
    trackEvent("game_resume");
    return true;
  }

  // 하던 게임 저장. 결과까지 봤으면 지우고, 남의 결과를 보는 동안에는 건드리지 않는다
  useEffect(() => {
    if (!pool || shared || sharedLineup) return;
    writeProgress(finished ? null : encodeProgress({ lineup, spin: pending, teamSkip, eraSkip, last }));
  }, [pool, shared, sharedLineup, finished, lineup, pending, teamSkip, eraSkip, last]);

  const full = isLineupFull(lineup);
  const picked: Picked[] | null = useMemo(() => {
    if (shared) return shared;
    if (!full || !finished) return null;
    return lineup.map((c, i) => ({ c: c!, team: teams[i]! }));
  }, [shared, full, finished, lineup, teams]);
  const result = useMemo(() => (picked ? simulateSeason(picked.map((p) => p.c)) : null), [picked]);
  const playoff = useMemo(() => (picked && result ? simulatePlayoffs(picked.map((p) => p.c), result.wins) : null), [picked, result]);
  useEffect(() => {
    setPoPhase("idle");
  }, [picked]);

  // 직접 완성한 판만 센다(공유 링크로 본 결과는 빼고)
  useEffect(() => {
    if (!result || shared || !picked) {
      setRecordStatus("off");
      return;
    }
    trackEvent("game_complete", { wins: result.wins, bonuses: result.rating.bonuses.map((b) => b.key).join(",") || "none" });
    // 플레이 수 세기 (로그인 없이 — 서버가 승수를 다시 계산) → 이번 주 상위 % 가 바로 보이게
    postGamePlay(encodeLineupParam(picked.map((p) => p.c))).then((st) => st && setStats(st));
    // 로그인한 사람은 내 기록에 저장 (같은 라인업은 서버에서 한 줄로)
    if (enabledLoginProviders().length === 0) return;
    if (!hasSignedInHint()) {
      setRecordStatus("signed_out");
      return;
    }
    let alive = true;
    setRecordStatus("saving");
    saveGameRecord({
      lineup: encodeLineupParam(picked.map((p) => p.c)),
      wins: result.wins,
      rating: result.rating.rating,
      bonuses: result.rating.bonuses.map((b) => b.key),
      names: picked.map((p) => `${p.c.nameKo} ${p.c.season}`),
    }).then((r) => {
      trackEvent("game_record_save", { result: r });
      if (alive) setRecordStatus(r);
    });
    return () => {
      alive = false;
    };
    // picked 는 result 와 함께 바뀐다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, shared]);

  // 결과가 나오면 주소에 라인업을 남긴다 (링크 공유)
  useEffect(() => {
    if (full && finished && !shared) window.history.replaceState(null, "", `${window.location.pathname}?l=${encodeLineupParam(lineup)}`);
  }, [full, finished, shared, lineup]);

  const spinning = eraSpinning || teamSpinning;

  /**
   * 릴 돌리기. 결과(next)는 이미 정해져 있고 화면은 보여 주기용으로 아무 값이나 번갈아 보이다가 멈춘다.
   * reels 에서 true 인 릴만 돈다: 처음 돌리기는 둘 다(왼쪽이 먼저 멈춤), 시즌 다시는 왼쪽만, 팀 다시는 오른쪽만.
   */
  function animateTo(next: Spin | null, reels: { era: boolean; team: boolean }) {
    if (!pool || !next) return;
    setPending(next);
    setLast(null);
    setResumed(false);
    setChoosing(null);
    setShowAll(false);
    setCurrent(null);
    if (timer.current) window.clearInterval(timer.current);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || (!reels.era && !reels.team)) {
      setReelEra(next.era);
      setReelTeam(next);
      setCurrent(next);
      return;
    }
    // 안 도는 릴은 바로 결과 값으로 (팀 다시: 시즌 그대로 / 시즌 다시: 같은 팀들의 그 시즌 로고·이름)
    if (!reels.era) setReelEra(next.era);
    if (!reels.team) setReelTeam(next);
    setEraSpinning(reels.era);
    setTeamSpinning(reels.team);
    // 둘 다 돌면 왼쪽 먼저·오른쪽 나중, 하나만 돌면 짧게
    const eraStop = reels.era ? ERA_STOP_MS : 0;
    const teamStop = reels.team ? (reels.era ? TEAM_STOP_MS : ERA_STOP_MS) : 0;
    const start = performance.now();
    let eraDone = !reels.era;
    let teamDone = !reels.team;
    timer.current = window.setInterval(() => {
      const t = performance.now() - start;
      setTick((k) => k + 1);
      if (!eraDone) {
        if (t >= eraStop) {
          eraDone = true;
          setReelEra(next.era);
          setEraSpinning(false);
        } else setReelEra(Math.floor(Math.random() * pool.eras.length));
      }
      if (!teamDone) {
        if (t >= teamStop) {
          teamDone = true;
          setReelTeam(next);
          setTeamSpinning(false);
        } else {
          const era = pool.eras[Math.floor(Math.random() * pool.eras.length)];
          const shuffled = [...era.teams].sort(() => Math.random() - 0.5).slice(0, GAME_SPIN_TEAMS);
          setReelTeam({ era: era.index, teamCodes: shuffled.map((t) => t.teamCode) });
        }
      }
      if (eraDone && teamDone) {
        window.clearInterval(timer.current!);
        timer.current = null;
        setCurrent(next);
      }
    }, TICK_MS);
  }

  function doSpin() {
    if (round === 0) trackEvent("game_start");
    trackEvent("game_spin");
    if (pool) animateTo(spin(pool, lineup, Math.random), { era: true, team: true });
  }

  function doRespinTeam() {
    if (!pool || !current) return;
    const next = respinTeam(pool, current, lineup, Math.random);
    if (!next) return;
    setTeamSkip(false);
    animateTo(next, { era: false, team: true });
  }

  function doRespinEra() {
    if (!pool || !current) return;
    const next = respinEra(pool, current, lineup, Math.random);
    if (!next) return;
    setEraSkip(false);
    // 팀은 그대로 두고 왼쪽 릴만 — 지금 팀이 그 시즌에 없어 팀이 바뀌는 경우만 오른쪽도 돈다
    const teamChanged = next.teamCodes.length !== current.teamCodes.length || next.teamCodes.some((c, i) => c !== current.teamCodes[i]);
    animateTo(next, { era: true, team: teamChanged });
  }

  function place(c: GameCandidate, slot: number) {
    if (!pool || !current) return;
    const team = teamOfCandidate(pool, current, c);
    if (!team) return;
    setLineup((l) => placePick(l, slot, c));
    setTeams((t) => t.map((x, i) => (i === slot ? team : x)));
    setLast({ slot, spin: current });
    setCurrent(null);
    setPending(null);
    setResumed(false);
    setChoosing(null);
  }

  /** 방금 뽑은 선수 취소 — 같은 슬롯으로 돌아가 다시 고른다(새로 돌리는 것이 아니다) */
  function undoPick() {
    if (!last) return;
    trackEvent("game_undo");
    setLineup((l) => l.map((x, i) => (i === last.slot ? null : x)));
    setTeams((t) => t.map((x, i) => (i === last.slot ? null : x)));
    setReelEra(last.spin.era);
    setReelTeam(last.spin);
    setCurrent(last.spin);
    setPending(last.spin);
    setLast(null);
  }

  /** 게임 도중 처음부터 (뽑은 선수가 있으면 한 번 묻는다) */
  function startOver() {
    if (round > 0 && !window.confirm(`뽑은 선수 ${round}명이 사라져요. 처음부터 할까요?`)) return;
    trackEvent("game_start_over");
    restart();
  }

  function choose(c: GameCandidate) {
    const slots = openSlotsFor(lineup, c);
    if (slots.length === 0) return;
    // 같은 묶음 칸만 남았으면(가드 둘 등) 바로, 다른 묶음 칸 중 고를 수 있으면(GF·FC) 칸을 묻는다
    if (new Set(slots.map((s) => GAME_SLOTS[s])).size === 1) place(c, slots[0]);
    else setChoosing(choosing === c.id ? null : c.id);
  }

  function restart() {
    if (timer.current) window.clearInterval(timer.current);
    setLineup(emptyLineup());
    setTeams(GAME_SLOTS.map(() => null));
    setCurrent(null);
    setReelEra(null);
    setReelTeam(null);
    setEraSpinning(false);
    setTeamSpinning(false);
    setTeamSkip(true);
    setEraSkip(true);
    setChoosing(null);
    setPending(null);
    setLast(null);
    setFinished(false);
    setResumed(false);
    setShared(null);
    setCopied(false);
    // 공유 결과 페이지(/game/r/…)에서 "나도 해 보기"면 빈 54-0 화면으로
    if (sharedLineup) {
      trackEvent("game_challenge");
      router.push("/game");
      return;
    }
    window.history.replaceState(null, "", window.location.pathname);
    // 지난 기록을 보다가 돌아온 경우: 하던 게임이 있으면 이어서
    if (shared && pool) resume(pool);
  }

  /** 결과 공유. share = 폰 기기 공유 창(카톡 등, 없으면 복사), copy = 글 + 주소 복사(2026-10-28 — 공유 창을 그냥 닫는 경우가 많아 옆에 둠).
   *  주소는 이 결과의 공유 페이지 */
  async function shareResult(place: "top" | "bottom", how: "share" | "copy" = "share") {
    if (!picked || !result) return;
    const slug = lineupToSlug(encodeLineupParam(picked.map((p) => p.c)));
    const url = `${window.location.origin}${slug ? gameResultPath(slug) : window.location.pathname + window.location.search}`;
    const text = shareText(result.wins, shared != null, {
      stage: poPhase === "done" && playoff ? playoff.stage : null,
      topPercent: stats && !shared ? weekTopPercent(stats.weekHist, result.wins) : null,
    });
    const base = { wins: result.wins, place: shared ? `shared_${place}` : place };
    if (how === "share" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: `54-0 ${recordLabel(result.wins)}`, text, url });
        trackEvent("game_share", { ...base, method: "native" });
      } catch (e) {
        // 공유 창을 그냥 닫음 — 센다(어디서 멈추는지 보려고)
        if (e instanceof DOMException && e.name === "AbortError") trackEvent("game_share", { ...base, method: "native_cancel" });
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      trackEvent("game_share", { ...base, method: how === "copy" ? "copy_link" : "copy" });
      setCopied(true);
    } catch {
      window.prompt("이 주소를 복사해 보내 주세요", url);
    }
  }

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 3000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const round = lineup.filter(Boolean).length;
  const eraLabel = pool && reelEra !== null ? pool.eras[reelEra]?.label ?? null : null;
  const reelTeams = pool && reelTeam ? teamsOf(pool, reelTeam) : [];
  const currentTeams = pool && current ? teamsOf(pool, current) : [];

  return (
    <main className="mx-auto max-w-5xl px-4 pt-5">
      <header className="mb-4">
        <h1 className="flex items-center gap-1 text-h1 font-bold">
          54-0 <InfoLink term="game54" className="ml-1" />
        </h1>
        <p className="mt-0.5 text-sub text-ink-2">역대 주전 5명을 뽑아 54전 전승에 도전하세요.</p>
      </header>

      {loadError ? (
        <div role="alert" className="surface-card rounded-container px-4 py-8 text-center text-body text-ink-2">
          <p>선수 목록을 불러오지 못했어요.</p>
          <button
            type="button"
            onClick={() => {
              setLoadError(false);
              setLoadTry((n) => n + 1);
            }}
            className="focus-ring mt-3 inline-flex h-10 cursor-pointer items-center rounded-control border border-line px-4 text-sub font-semibold text-ink transition-colors duration-200 hover:bg-surface-2"
          >
            다시 불러오기
          </button>
        </div>
      ) : !pool ? (
        <div className="space-y-3" aria-busy="true" aria-label="불러오는 중">
          <Skeleton className="h-28 rounded-container" />
          <Skeleton className="h-40 rounded-container" />
        </div>
      ) : picked && result ? (
        <ResultView
          picked={picked}
          result={result}
          colors={colors}
          shared={!!shared}
          copied={copied}
          canShare={canShare}
          recordStatus={recordStatus}
          onShare={shareResult}
          onRestart={restart}
          stats={stats}
          playoff={playoff}
          poPhase={poPhase}
          onPlayoffStart={() => {
            trackEvent("game_playoff_start", { wins: result.wins });
            setPoPhase("playing");
          }}
          onPlayoffDone={() => {
            setPoPhase("done");
            if (playoff) trackEvent("game_playoff_complete", { result: playoff.stage, wins: result.wins });
          }}
        />
      ) : (
        <>
          {/* 2026-12-07 사용자 "54-0 첫 화면 정리": 바로 시작하게 다섯 칸·슬롯머신을 맨 위로, 게임 방법·전체 기록은 아래로 (주간 순위는 그 아래 GameRankingFold) */}
          <LineupBoard lineup={lineup} teams={teams} />
          <div className="mt-2 flex min-h-10 items-center justify-between gap-2">
            <p className="tabular text-sub text-ink-2">
              {resumed && <span className="font-semibold text-ink">하던 게임을 이어서 해요 · </span>}
              라운드 {Math.min(round + 1, GAME_ROUNDS)}/{GAME_ROUNDS} · 외국 선수 {foreignCount(lineup)}/{GAME_FOREIGN_MAX}
            </p>
            {(round > 0 || current) && !spinning && (
              <button
                type="button"
                onClick={startOver}
                className="focus-ring h-10 shrink-0 cursor-pointer rounded-control px-2 text-sub font-semibold text-ink-2 transition-colors duration-200 hover:bg-surface-2 hover:text-ink"
              >
                처음부터
              </button>
            )}
          </div>

          <section aria-label="슬롯머신" className="surface-card mt-2 rounded-container p-3 sm:p-4">
            <div className="grid grid-cols-2 gap-2 sm:gap-3" aria-live="polite" aria-busy={spinning}>
              <SlotReel title="시즌" spinning={eraSpinning} tick={tick}>
                {eraLabel ? (
                  // deslop-ignore-next-line 11
                  <span className="tabular text-[34px] leading-none font-black tracking-tight text-ink sm:text-[44px]">{eraLabel}</span>
                ) : (
                  <ReelBlank />
                )}
              </SlotReel>
              <SlotReel title={`팀 ${GAME_SPIN_TEAMS}개`} spinning={teamSpinning} tick={tick}>
                {reelTeams.length > 0 ? (
                  <span className="flex w-full min-w-0 flex-col gap-1.5">
                    {reelTeams.map((t) => (
                      <span key={t.teamCode} className="flex min-w-0 items-center gap-2">
                        <TeamLogo logoUrl={t.logoUrl} shortName={t.name} color={t.color} size={28} />
                        <span className="min-w-0 truncate text-sub font-bold text-ink sm:text-body">{t.name}</span>
                      </span>
                    ))}
                  </span>
                ) : (
                  <ReelBlank />
                )}
              </SlotReel>
            </div>
            {!current && !spinning && (
              <button
                type="button"
                onClick={full ? () => setFinished(true) : doSpin}
                className="focus-ring mt-3 h-12 w-full cursor-pointer rounded-control bg-ink text-body font-bold text-surface transition-colors duration-200 hover:bg-ink-2"
              >
                {full ? "54경기 결과 보기" : "슬롯 돌리기"}
              </button>
            )}
            {!current && !spinning && last && lineup[last.slot] && (
              <button
                type="button"
                onClick={undoPick}
                className="focus-ring mt-2 flex h-11 w-full min-w-0 cursor-pointer items-center justify-center rounded-control border border-line bg-surface px-3 text-body font-semibold text-ink transition-colors duration-200 hover:bg-surface-2"
              >
                <span className="truncate">방금 뽑은 {lineup[last.slot]!.nameKo}</span>
                <span className="shrink-0">&nbsp;취소</span>
              </button>
            )}
            {(current || spinning) && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <SkipButton label="시즌 다시" left={eraSkip} disabled={spinning} onClick={doRespinEra} />
                <SkipButton label="팀 다시" left={teamSkip} disabled={spinning} onClick={doRespinTeam} />
              </div>
            )}
          </section>

          {current && currentTeams.length > 0 && !spinning && (
            <CandidateList
              teams={currentTeams}
              sort={sort}
              onSort={setSort}
              lineup={lineup}
              choosing={choosing}
              showAll={showAll}
              onShowAll={() => setShowAll(true)}
              onChoose={choose}
              onPlace={place}
            />
          )}

          <div className="mt-6">
            <GameRules
              open={rulesOpen}
              onToggle={(next) => {
                setRulesOpen(next);
                trackFilters("game", { rules: next ? "open" : "close" });
              }}
            />
          </div>
          {round === 0 && <GameStatsStrip stats={stats} />}
        </>
      )}
    </main>
  );
}

function findTeam(pool: GamePool, c: GameCandidate): GameTeam {
  return findCandidateTeam(pool, c) ?? { teamCode: "", name: "", logoUrl: null, color: FALLBACK_TEAM_COLOR, candidates: [] };
}

/** 슬롯머신 한 대: 이름표 + 창. 도는 동안 값이 바뀔 때마다 위에서 내려오고, 멈추면 한 번 튕긴다 */
function SlotReel({ title, spinning, tick, children }: { title: string; spinning: boolean; tick: number; children: React.ReactNode }) {
  const [stopKey, setStopKey] = useState(0);
  const was = useRef(spinning);
  useEffect(() => {
    if (was.current && !spinning) setStopKey((k) => k + 1);
    was.current = spinning;
  }, [spinning]);
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-center text-caption font-bold text-ink-2">{title}</span>
      <div className="mt-1 flex h-32 items-center justify-center overflow-hidden rounded-card border-2 border-ink bg-surface-2 px-2 sm:h-36">
        <span key={spinning ? `t${tick}` : `s${stopKey}`} className={`flex min-w-0 justify-center ${spinning ? "reel-tick" : "reel-stop"}`}>
          {children}
        </span>
      </div>
    </div>
  );
}

function ReelBlank() {
  // deslop-ignore-next-line 11
  return <span className="text-[40px] leading-none font-black text-ink-3">?</span>;
}

function SkipButton({ label, left, disabled, onClick }: { label: string; left: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={!left || disabled}
      onClick={onClick}
      className="focus-ring h-11 cursor-pointer rounded-control border border-line bg-surface text-body font-semibold text-ink transition-colors duration-200 hover:bg-surface-2 disabled:cursor-not-allowed disabled:text-ink-3 disabled:hover:bg-surface"
    >
      {label} <span className="tabular text-sub font-medium text-ink-3">{left ? "1번 남음" : "씀"}</span>
    </button>
  );
}

/** 주전 다섯 칸 — 등급은 여기서도 숨기고 마지막 결과 화면에서만 공개 */
function LineupBoard({ lineup, teams }: { lineup: Lineup; teams: (GameTeam | null)[] }) {
  return (
    <ol aria-label="주전 라인업" className="grid grid-cols-5 gap-1.5 sm:gap-2">
      {GAME_SLOTS.map((g, i) => {
        const c = lineup[i];
        const team = teams[i];
        return (
          <li
            key={i}
            className={`flex min-w-0 flex-col items-center rounded-card px-1 py-2 text-center ${c ? "surface-card" : "border border-dashed border-line"}`}
          >
            <span className="text-caption font-semibold text-ink-3">{SLOT_LABELS[g]}</span>
            {c && team ? (
              <>
                <span className="mt-1">
                  <PlayerAvatar photoUrl={c.photoUrl} nameKo={c.nameKo} color={team.color} size={44} />
                </span>
                <span className="mt-1 w-full truncate text-caption font-bold text-ink">{c.nameKo}</span>
                <span className="tabular w-full truncate text-caption text-ink-3">{c.span}</span>
              </>
            ) : (
              // 빈 아바타 자리 (원형은 아바타 모양이라 허용)
              // deslop-ignore-next-line 19
              <span className="mt-1 flex size-11 items-center justify-center rounded-full bg-surface-2 text-caption text-ink-3">{g}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * 후보 표 열 너비 — 머리글과 줄이 같은 격자를 쓴다. 폰(390px)에서도 가로 스크롤 없이 9열:
 * 이름(나머지) · 팀 로고 · 포지션 약자 · 숫자 6열. PC 는 사진·팀 이름·포지션 이름까지
 */
const CAND_GRID =
  "grid grid-cols-[minmax(0,1fr)_1.5rem_2.5rem_repeat(6,1.75rem)] items-center sm:grid-cols-[minmax(0,1fr)_6rem_5.5rem_repeat(6,3rem)] sm:gap-x-2";

interface ListProps {
  teams: GameTeam[];
  sort: { key: SortKey; dir: SortDir };
  onSort: (s: { key: SortKey; dir: SortDir }) => void;
  lineup: Lineup;
  choosing: string | null;
  showAll: boolean;
  onShowAll: () => void;
  onChoose: (c: GameCandidate) => void;
  onPlace: (c: GameCandidate, slot: number) => void;
}

/** 세 팀 후보를 표 하나로: 머리글을 누르면 그 열로 정렬(다시 누르면 반대 순서). 고를 수 있는 선수 먼저, 못 고르는 선수는 흐리게 + 까닭. 등급·점수는 보이지 않는다 */
function CandidateList({ teams, sort, onSort, lineup, choosing, showAll, onShowAll, onChoose, onPlace }: ListProps) {
  const [pos, setPos] = useState<PositionChip>("all");
  const teamOf = new Map(teams.flatMap((t) => t.candidates.map((c) => [c, t] as const)));
  const all = teams.flatMap((t) => t.candidates);
  const sorted = sortCandidatesBy(filterByPositionChip(all, pos), sort.key, sort.dir, (c) => teamOf.get(c)?.name ?? "");
  const ordered = [...sorted.filter((c) => canPick(lineup, c)), ...sorted.filter((c) => !canPick(lineup, c))];
  const visible = showAll ? ordered : ordered.slice(0, CANDIDATES_VISIBLE);
  return (
    <section aria-labelledby="cand-title" className="mt-4">
      <h2 id="cand-title" className="text-h2 font-bold">
        한 명을 고르세요 <span className="text-sub font-medium text-ink-3">{all.length}명 · 그 시즌 경기당 기록</span>
      </h2>
      <ChipRow
        label="포지션"
        className="mt-2"
        chips={POSITION_CHIPS.map((p) => ({
          value: p,
          label: (
            <>
              {p === "all" ? "전체" : SLOT_LABELS[p]}
              <span className="tabular text-sub font-medium opacity-70">{filterByPositionChip(all, p).length}</span>
            </>
          ),
        }))}
        value={pos}
        onChange={(v) => {
          setPos(v);
          trackFilters("game", { position: v });
        }}
      />
      {ordered.length === 0 ? (
        <p className="surface-card mt-2 rounded-container px-4 py-6 text-center text-body text-ink-2">
          이 포지션 선수가 없습니다.{" "}
          <button type="button" onClick={() => setPos("all")} className="focus-ring rounded-control font-semibold text-ink underline">
            전체 보기
          </button>
        </p>
      ) : (
        <div className="surface-card mt-2 rounded-container">
          {/* 머리글 = 정렬 버튼 */}
          <div className={`${CAND_GRID} border-b border-line px-2 sm:px-3`}>
            {SORT_COLUMNS.map((col) => {
              const active = col.key === sort.key;
              const dirText = active ? (sort.dir === "desc" ? (col.numeric ? "높은 순" : "역순") : col.numeric ? "낮은 순" : "가나다순") : "";
              return (
                <button
                  key={col.key}
                  type="button"
                  onClick={() => {
                    const next = nextSort(sort, col.key);
                    onSort(next);
                    trackFilters("game", { sort: `${next.key}_${next.dir}` });
                  }}
                  aria-label={`${col.label}${active ? ` (지금 ${dirText})` : ""} 정렬`}
                  className={`focus-ring-inset flex h-11 min-w-0 cursor-pointer flex-col justify-center rounded-control text-caption transition-colors duration-200 hover:bg-surface-2 ${
                    col.key === "name" ? "items-start pl-1" : "items-center"
                  } ${active ? "font-bold text-ink" : "font-medium text-ink-3"}`}
                >
                  <span className="max-w-full truncate">
                    {col.key === "team" ? (
                      <>
                        <span className="sm:hidden">팀</span>
                        <span className="hidden sm:inline">{col.label}</span>
                      </>
                    ) : (
                      col.label
                    )}
                  </span>
                  <span aria-hidden className="h-4">
                    {active && (sort.dir === "desc" ? <IconChevronDown size={16} /> : <IconChevronUp size={16} />)}
                  </span>
                </button>
              );
            })}
          </div>
          <ul className="divide-y divide-line">
            {visible.map((c) => {
              const reason = pickBlockReason(lineup, c);
              const slots = openSlotsFor(lineup, c);
              const team = teamOf.get(c)!;
              const num = (key: SortStat, text: string) => (
                <span key={key} className={`text-center text-caption sm:text-body ${reason ? "text-ink-3" : key === sort.key ? "font-bold text-ink" : "text-ink-2"}`}>
                  {text}
                </span>
              );
              return (
                <li key={`${c.id}:${c.seasonCode}`}>
                  <button
                    type="button"
                    disabled={!!reason}
                    onClick={() => onChoose(c)}
                    aria-expanded={slots.length > 1 ? choosing === c.id : undefined}
                    className={`${CAND_GRID} tabular focus-ring-inset min-h-12 w-full cursor-pointer px-2 py-1.5 text-left transition-colors duration-200 hover:bg-surface-2 disabled:cursor-not-allowed disabled:hover:bg-transparent sm:px-3`}
                  >
                    <span className="flex min-w-0 items-center gap-2 pl-1">
                      <span className="hidden sm:inline-flex">
                        <PlayerAvatar photoUrl={c.photoUrl} nameKo={c.nameKo} color={team.color} size={32} className={reason ? "opacity-40" : ""} />
                      </span>
                      <span className="min-w-0">
                        <span className={`block truncate text-sub font-bold sm:text-body ${reason ? "text-ink-3" : "text-ink"}`}>{c.nameKo}</span>
                        {(reason || c.foreign || c.asia) && (
                          <span className="block truncate text-caption text-ink-3">{reason ?? (c.foreign ? "외국 선수" : "아시아쿼터")}</span>
                        )}
                      </span>
                    </span>
                    <span className="flex min-w-0 items-center justify-center gap-1.5 sm:justify-start">
                      <TeamLogo logoUrl={team.logoUrl} shortName={team.name} color={team.color} size={20} />
                      <span className="hidden truncate text-sub text-ink-2 sm:inline">{team.name}</span>
                    </span>
                    <span className="truncate text-center text-caption font-semibold text-ink-2 sm:text-sub">
                      <span className="sm:hidden">{c.position}</span>
                      <span className="hidden sm:inline">{positionLabel(c.position) ?? c.position}</span>
                    </span>
                    {num("ppg", c.ppg.toFixed(1))}
                    {num("rpg", c.rpg.toFixed(1))}
                    {num("apg", c.apg.toFixed(1))}
                    {num("spg", c.spg.toFixed(1))}
                    {num("bpg", c.bpg.toFixed(1))}
                    {num("tpPct", c.tpPct == null ? "–" : c.tpPct.toFixed(1))}
                  </button>
                  {choosing === c.id && (
                    <div className="flex gap-2 px-3 pb-3">
                      {[...new Set(slots.map((s) => GAME_SLOTS[s]))].map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => onPlace(c, slots.find((s) => GAME_SLOTS[s] === g)!)}
                          className="focus-ring h-10 flex-1 cursor-pointer rounded-control bg-ink text-sub font-bold text-surface transition-colors duration-200 hover:bg-ink-2"
                        >
                          {SLOT_LABELS[g]} 칸에
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {!showAll && ordered.length > CANDIDATES_VISIBLE && (
        <button
          type="button"
          onClick={onShowAll}
          className="focus-ring mt-2 h-11 w-full cursor-pointer rounded-control border border-line bg-surface text-body font-semibold text-ink transition-colors duration-200 hover:bg-surface-2"
        >
          더 보기 ({ordered.length - CANDIDATES_VISIBLE}명)
        </button>
      )}
    </section>
  );
}

interface ResultProps {
  picked: Picked[];
  result: SeasonResult;
  colors: ThemeColors;
  shared: boolean;
  copied: boolean;
  canShare: boolean;
  recordStatus: GameSaveResult | "saving" | "off";
  onShare: (place: "top" | "bottom", how?: "share" | "copy") => void;
  onRestart: () => void;
  stats: GamePlayStats | null;
  playoff: PlayoffResult | null;
  poPhase: PlayoffPhase;
  onPlayoffStart: () => void;
  onPlayoffDone: () => void;
}

/** 결과 아래 한 줄: 내 기록에 저장됐는지 / 로그인하면 저장된다는 안내 */
function RecordNotice({ status }: { status: ResultProps["recordStatus"] }) {
  if (status === "off") return null;
  const link = "focus-ring link-shortcut";
  return (
    <p role="status" className="mt-2 text-sub text-ink-2">
      {status === "saving" && "내 기록에 저장 중…"}
      {status === "saved" && (
        <>
          내 기록에 저장했어요.{" "}
          <Link href="/me#game-history" className={link}>
            내 기록 보기
          </Link>{" "}
          <a href="#ranking" className={link}>
            주간 순위
          </a>
        </>
      )}
      {status === "signed_out" && (
        <>
          로그인하면 54-0 기록이 쌓이고 주간 순위에도 올라요.{" "}
          <Link href="/me" className={link}>
            로그인
          </Link>
        </>
      )}
      {status === "failed" && "기록을 저장하지 못했어요. 링크 복사로 결과를 남겨 둘 수 있어요."}
    </p>
  );
}

/**
 * 결과 맨 위 공유 권유 칸 (2026-10-27): 성적에 맞춘 한 줄 + 큰 "결과 공유하기"(폰은 카톡 등 공유 창) + "링크 복사"(2026-10-28).
 * 친구가 보낸 결과로 들어온 사람에게는 "나도 해 보기"가 먼저.
 */
function ShareCta({ wins, shared, copied, canShare, stats, onShare, onRestart }: { wins: number; shared: boolean; copied: boolean; canShare: boolean; stats: GamePlayStats | null; onShare: (how: "share" | "copy") => void; onRestart: () => void }) {
  const cta = shareCta(wins, shared);
  const primary =
    "focus-ring inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-control bg-series-1 px-5 text-body font-bold text-white transition-colors duration-200 hover:bg-ink";
  const secondary =
    "focus-ring inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-control border border-line bg-surface px-5 text-body font-semibold text-ink transition-colors duration-200 hover:bg-surface-2";
  const copyLabel = copied ? "복사했어요" : "링크 복사";
  return (
    <div className="surface-card mb-3 rounded-container p-4 sm:flex sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-h2 font-bold text-ink">{cta.title}</p>
        <p className="mt-1 text-sub text-ink-2">{cta.body}</p>
        <GameRankLine stats={stats} wins={wins} />
      </div>
      <div className={`mt-3 grid shrink-0 gap-2 sm:mt-0 sm:flex ${shared || canShare ? "grid-cols-2" : ""}`}>
        {shared ? (
          <>
            <button type="button" onClick={onRestart} className={`${primary} col-span-2`}>
              나도 해 보기
            </button>
            {canShare && (
              <button type="button" onClick={() => onShare("share")} className={secondary}>
                <IconShare size={20} />
                보내기
              </button>
            )}
            <button type="button" onClick={() => onShare("copy")} className={`${secondary} ${canShare ? "" : "col-span-2"}`}>
              <IconLink size={20} />
              {copyLabel}
            </button>
          </>
        ) : (
          <>
            {canShare && (
              <button type="button" onClick={() => onShare("share")} className={primary}>
                <IconShare size={20} />
                결과 공유하기
              </button>
            )}
            <button type="button" onClick={() => onShare("copy")} className={canShare ? secondary : primary}>
              <IconLink size={20} />
              {copyLabel}
            </button>
          </>
        )}
      </div>
      <p role="status" aria-live="polite" className={`mt-2 text-caption text-ink-2 ${copied ? "" : "hidden"}`}>
        카카오톡이나 커뮤니티에 붙여 넣으면 결과 카드가 같이 떠요.
      </p>
    </div>
  );
}

function ResultView({ picked, result, colors, shared, copied, canShare, recordStatus, onShare, onRestart, stats, playoff, poPhase, onPlayoffStart, onPlayoffDone }: ResultProps) {
  const shownPlayoff = poPhase === "done" ? playoff : null;
  const { exportRef, saving, saveError, save } = useCardSave(colors.surface);
  const fileName = `54-0-${result.wins}-${result.losses}.png`;
  const secondary =
    "focus-ring h-11 cursor-pointer rounded-control border border-line bg-surface text-body font-semibold text-ink transition-colors duration-200 hover:bg-surface-2";
  return (
    <section aria-label="시즌 결과">
      <ShareCta wins={result.wins} shared={shared} copied={copied} canShare={canShare} stats={stats} onShare={(how) => onShare("top", how)} onRestart={onRestart} />
      <ResultCard picked={picked} result={result} playoff={shownPlayoff} colors={colors} official />
      <GamePlayoffs
        wins={result.wins}
        playoff={playoff}
        players={picked.map((p) => p.c)}
        phase={poPhase}
        colors={colors}
        onStart={onPlayoffStart}
        onDone={onPlayoffDone}
      />
      <div className={`mt-3 grid grid-cols-2 gap-2 ${canShare ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        {canShare && (
          <button
            type="button"
            onClick={() => onShare("bottom", "share")}
            className="focus-ring inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-control bg-ink text-body font-bold text-surface transition-colors duration-200 hover:bg-ink-2"
          >
            <IconShare size={20} />
            결과 공유하기
          </button>
        )}
        <button
          type="button"
          onClick={() => onShare("bottom", "copy")}
          className={canShare ? `${secondary} inline-flex items-center justify-center gap-2` : "focus-ring col-span-2 inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-control bg-ink text-body font-bold text-surface transition-colors duration-200 hover:bg-ink-2 sm:col-span-1"}
        >
          <IconLink size={20} />
          {copied ? "복사했어요" : "링크 복사"}
        </button>
        <button type="button" onClick={() => save(fileName)} disabled={saving} className={secondary}>
          {saving ? "저장 중…" : "이미지 저장"}
        </button>
        <button type="button" onClick={onRestart} className={secondary}>
          {shared ? "나도 해 보기" : "다시 하기"}
        </button>
      </div>
      <RecordNotice status={recordStatus} />
      {saveError && <p className="mt-2 text-sub text-ink-2">{saveError}</p>}
      {saving && (
        <ExportImages>
          <div aria-hidden className="pointer-events-none fixed top-0" style={{ left: -10000 }}>
            <div ref={exportRef} className="w-[440px] bg-surface p-3">
              <ResultCard picked={picked} result={result} playoff={shownPlayoff} colors={colors} official={false} />
            </div>
          </div>
        </ExportImages>
      )}
    </section>
  );
}

/** 예상 기록 칸 아래 변화 "+1.3"(빨강) · "−2.2"(파랑) · "0"(회색) — 리더보드 순위 변동과 같은 색 */
function DeltaLine({ now, before }: { now: number; before: number }) {
  const d = now - before;
  const text = deltaText(d);
  const tone = text === "0" ? "text-ink-3" : d > 0 ? "text-[var(--div-hot)]" : "text-[var(--div-cold)]";
  return <span className={`block text-caption font-bold ${tone}`}>{text}</span>;
}

// 코트 그림·다섯 자리는 HalfCourt (팀 올타임 베스트 5 와 같이 쓴다)

/** 결과 카드 (화면·저장 이미지 공용). official=false 는 저장 사본 — ExportImages 안이라 사진·로고를 중계 주소로 그린다 */
function ResultCard({ picked, result, playoff, colors, official }: { picked: Picked[]; result: SeasonResult; playoff: PlayoffResult | null; colors: ThemeColors; official: boolean }) {
  // 이 팀에서의 예상 기록·예상 MVP (2026-11-08, lib/game-projection) — 올스타끼리 모이면 공을 나눠 가진다
  const projection = projectLineup(picked.map((p) => p.c));
  const proj = new Map(projection.rows.map((r) => [r.id, r]));
  const mvp = picked.find((p) => p.c.id === projection.mvpId) ?? picked[0];
  const mvpLine = proj.get(mvp.c.id)!;
  const perfect = result.wins === GAME_SEASON_GAMES;
  const totals = lineupTotals(projection.rows.map((r, i) => ({ ...picked[i].c, ...r })));
  const rawTotals = lineupTotals(picked.map((p) => p.c));
  return (
    <div className="surface-card rounded-container p-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sub font-semibold text-ink-2">54-0 · KBL 역대 라인업</p>
          <p className="tabular mt-1 flex items-baseline gap-2">
            {/* deslop-ignore-next-line 11 */}
            <span className="text-[56px] leading-none font-black tracking-tight text-ink">
              {result.wins}-{result.losses}
            </span>
            {perfect && (
              <span className="rounded-control px-1.5 py-0.5 text-sub font-bold" style={{ background: colors.gradeS, color: colors.gradeSInk }}>
                전승
              </span>
            )}
          </p>
          <p className="mt-1 text-body font-semibold text-ink">{resultVerdict(result.wins)}</p>
          {playoff && (
            <p className="tabular mt-1 flex flex-wrap items-center gap-1.5 text-sub text-ink-2">
              {playoff.champion && (
                <span className="rounded-control px-1.5 py-0.5 font-bold" style={{ background: colors.gradeS, color: colors.gradeSInk }}>
                  우승
                </span>
              )}
              {playoff.rounds.map((r) => `${r.label === "챔피언결정전" ? "챔프전" : r.label} ${r.wins}-${r.losses}`).join(" · ")}
              {playoff.finalsMvpId && ` · 챔프전 MVP ${picked.find((p) => p.c.id === playoff.finalsMvpId)?.c.nameKo ?? ""}`}
            </p>
          )}
        </div>
        <p className="tabular shrink-0 text-right text-caption text-ink-3">
          팀 전력 {result.rating.rating.toFixed(1)}
          {result.rating.bonuses.length > 0 && (
            <span className="block">가산·케미 {bonusPoints(Math.round((result.rating.rating - result.rating.base) * 10) / 10)}</span>
          )}
        </p>
      </div>

      {/* 코트 위 다섯 명 — PC 에서도 너무 커지지 않게 폭을 묶는다 */}
      <div className="relative mx-auto mt-4 aspect-[15/16] w-full max-w-md max-[359px]:aspect-[15/19] sm:aspect-[15/14] overflow-hidden rounded-card bg-surface-2">
        <CourtLines />
        {picked.map((p, i) => {
          const spot = COURT_SPOTS[i];
          return (
            <div
              key={p.c.id}
              className="absolute flex w-32 -translate-x-1/2 -translate-y-6 flex-col items-center text-center sm:-translate-y-8"
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            >
              {/* 폰은 코트가 작아 사진·이름표를 줄인다 (윙 이름표가 로우 사진에 겹치지 않게) */}
              {/* 화면에서는 사진·이름이 선수 페이지, 팀이 팀 페이지 (2026-10-14) — 저장 이미지(official=false)는 링크 없음 */}
              {/* deslop-ignore-next-line 19 */}
              <PlayerLink id={official ? p.c.id : null} season={p.c.seasonCode} tabIndex={-1} aria-label={`${p.c.nameKo} 선수 페이지`} className="flex rounded-full">
                <span className="flex sm:hidden">
                  <PlayerAvatar photoUrl={p.c.photoUrl} nameKo={p.c.nameKo} color={p.team.color} size={48} official={official} />
                </span>
                <span className="hidden sm:flex">
                  <PlayerAvatar photoUrl={p.c.photoUrl} nameKo={p.c.nameKo} color={p.team.color} size={64} official={official} />
                </span>
              </PlayerLink>
              <span className="surface-card mt-1 flex max-w-full flex-col rounded-control px-1.5 py-0.5 sm:px-2 sm:py-1">
                <span className="flex min-w-0 items-center justify-center gap-1">
                  <PlayerLink id={official ? p.c.id : null} season={p.c.seasonCode} className="hit-y truncate text-sub font-bold text-ink hover:underline">
                    {p.c.nameKo}
                  </PlayerLink>
                  <GradeChip score={p.c.score} color={p.team.color} colors={colors} />
                </span>
                <span className="tabular truncate text-caption text-ink-2">
                  {SLOT_LABELS[GAME_SLOTS[i]]}
                  {p === mvp ? " · 예상 MVP" : ""}
                </span>
                <span className="tabular truncate text-caption text-ink-3">
                  <TeamLink code={official ? p.team.teamCode : null} season={p.c.seasonCode} place="game_result" className="hit-y">
                    {teamShortLabel(p.team.name)}
                  </TeamLink>{" "}
                  {p.c.span}
                </span>
              </span>
            </div>
          );
        })}
      </div>

      {/* 예상 MVP + 이 팀에서의 예상 기록(그 시즌 기록과 다르면 아래 작게) */}
      <p className="mt-4 rounded-card border border-line px-3 py-2 text-sub text-ink-2">
        <span className="font-bold text-ink">예상 MVP {mvp.c.nameKo}</span>
        <span className="tabular">
          {" "}
          · {mvpLine.ppg.toFixed(1)}득점 {mvpLine.rpg.toFixed(1)}리바 {mvpLine.apg.toFixed(1)}어시
        </span>
      </p>
      <table className="tabular mt-3 w-full table-fixed text-caption">
        <caption className="mb-1 text-left text-sub font-bold text-ink">
          이 팀에서 예상 기록 <span className="font-normal text-ink-3">· 아래 숫자는 그 시즌 기록보다 늘거나 준 만큼</span>
        </caption>
        <thead>
          <tr className="text-ink-3">
            <th scope="col" className="w-[34%] py-1 text-left font-medium">선수</th>
            {STAT_COLS.map((s) => (
              <th key={s.key} scope="col" className="py-1 text-right font-medium">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-y border-line">
          {picked.map((p, i) => (
            <tr key={p.c.id}>
              <th scope="row" className="truncate py-1.5 text-left font-semibold text-ink">
                <span className="mr-1.5 font-medium text-ink-3" aria-label={SLOT_LABELS[GAME_SLOTS[i]]}>{GAME_SLOTS[i]}</span>
                {official ? (
                  <Link href={playerHref(p.c.id, p.c.seasonCode)} className="focus-ring rounded-control hover:underline">
                    {p.c.nameKo}
                  </Link>
                ) : (
                  p.c.nameKo
                )}
              </th>
              {STAT_COLS.map((s) => {
                const v = proj.get(p.c.id)?.[s.key] ?? p.c[s.key];
                return (
                  <td key={s.key} className="py-1.5 text-right align-top text-sub font-semibold text-ink">
                    {v.toFixed(1)}
                    <DeltaLine now={v} before={p.c[s.key]} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-bold text-ink">
            <th scope="row" className="py-1.5 text-left">합계</th>
            {STAT_COLS.map((s) => (
              <td key={s.key} className="py-1.5 text-right align-top text-sub">
                {totals[s.key].toFixed(1)}
                <DeltaLine now={totals[s.key]} before={rawTotals[s.key]} />
              </td>
            ))}
          </tr>
        </tfoot>
      </table>

      <BonusList bonuses={result.rating.bonuses} picked={picked} official={official} />

      <h3 className="mt-4 text-sub font-bold text-ink">팀 능력치</h3>
      <ul className="mt-1.5 space-y-1.5">
        {RADAR_AXES.map((a) => {
          const v = result.rating.axes[a];
          const weak = a === result.rating.weakest;
          return (
            <li key={a} className="tabular flex items-center gap-2 text-caption">
              <span className={`flex w-24 shrink-0 items-center gap-1 ${weak ? "font-bold text-ink" : "text-ink-2"}`}>
                {RADAR_AXIS_LABELS[a]}
                {weak && <span className="rounded-control border border-line px-1 font-semibold text-ink-2">약점</span>}
              </span>
              <span className="h-2 flex-1 overflow-hidden rounded-[2px] bg-surface-2">
                <span className="block h-full" style={{ width: `${v}%`, background: colors.series1 }} />
              </span>
              <span className={`w-8 shrink-0 text-right ${weak ? "font-bold text-ink" : "text-ink-2"}`}>{v}</span>
            </li>
          );
        })}
      </ul>
      {!official && <p className="mt-3 text-caption text-ink-3">KBL - Stats Reference · 비영리 팬 프로젝트</p>}
    </div>
  );
}

/** 뽑은 뒤에만 보이는 종합 등급 글자 (고를 때는 등급을 숨긴다) */
/** 게임 방법·점수 계산·가산점 안내 — 접힌 버튼 한 줄, 누르면 펼침 */
function GameRules({ open, onToggle }: { open: boolean; onToggle: (next: boolean) => void }) {
  const fmt = (v: number) => `+${v}`;
  return (
    <section aria-label="게임 방법" className="surface-card rounded-container">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="game-rules"
        onClick={() => onToggle(!open)}
        className="focus-ring-inset flex h-12 w-full cursor-pointer items-center justify-between rounded-container px-4 text-left text-body font-bold text-ink transition-colors duration-200 hover:bg-surface-2"
      >
        {open ? "게임 방법 닫기" : "게임 방법 보기"}
        {open ? <IconChevronUp size={20} /> : <IconChevronDown size={20} />}
      </button>
      {open && (
        <div id="game-rules" className="space-y-4 border-t border-line px-4 pt-3 pb-4 text-sub text-ink-2">
          <div>
            <h2 className="text-sub font-bold text-ink">이렇게 해요</h2>
            <ol className="mt-1 list-decimal space-y-1 pl-5">
              <li>슬롯을 돌리면 시즌 하나와 그 시즌 팀 3개가 나와요.</li>
              <li>세 팀 선수 중 한 명을 골라 빈 칸에 넣어요. 칸은 가드 2·포워드 2·센터 1, 외국 선수는 2명까지예요(아시아쿼터는 세지 않아요).</li>
              <li>다섯 번 하면 주전 5명 완성. 54경기를 치른 성적이 바로 나와요.</li>
              <li>정규리그 1위(39승 이상)면 플레이오프를 이어서 할 수 있어요. 4강(5전 3승)과 챔프전(7전 4승)을 이기면 우승이에요.</li>
            </ol>
            <p className="mt-1.5 text-caption text-ink-3">
              시즌 다시·팀 다시는 한 번씩 쓸 수 있어요. 같은 선수는 시즌이 달라도 한 번만 뽑을 수 있어요.
            </p>
          </div>
          <div>
            <h2 className="text-sub font-bold text-ink">점수는 이렇게 매겨요</h2>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>선수마다 그 시즌 종합 점수(1~99)가 숨어 있어요. 같은 시즌 선수끼리 비교한 점수라 옛 선수도 공평해요. 등급은 결과에서 공개돼요.</li>
              <li>
                <span className="font-semibold text-ink">팀 전력</span> = 다섯 명 점수 평균 75% + 6가지 능력(공격·수비·리바운드·슈팅·리딩·효율)마다 가장 잘하는 선수 점수 25% + 가산점
              </li>
              <li>전력이 높을수록 한 경기를 이길 확률이 올라가요. 54경기를 다 이기면 54-0! S급 5명을 모아도 다섯 판에 한 번꼴이에요.</li>
              <li>올스타끼리 모이면 공을 나눠 가져서 각자 기록이 줄어요. 결과에 이 팀에서의 예상 기록과 예상 MVP가 나와요.</li>
              <li>플레이오프에서는 선수마다 그 시즌 플레이오프 기록으로 전력을 다시 매겨요. 큰 경기에 강했던 선수가 빛나요.</li>
            </ul>
          </div>
          <div>
            <h2 className="text-sub font-bold text-ink">가산점·케미</h2>
            <dl className="mt-1 divide-y divide-line rounded-card border border-line">
              {[
                { name: "동문 케미", rule: `같은 학교 출신이 ${CHEM_SCHOOL_MIN}명 이상`, pts: fmt(CHEM_SCHOOL_BONUS) },
                { name: "프라임 타임", rule: `선수 커리어 최고 시즌(프라임)으로 뽑은 선수가 ${CHEM_PRIME_MIN}명 이상`, pts: fmt(CHEM_PRIME_BONUS) },
                { name: "우승 DNA", rule: "그 시즌 정규리그 1위 팀 선수 1명마다", pts: fmt(CHEM_CHAMP_PER) },
                { name: "궂은일 담당", rule: `공격은 약해도(${GLUE_OFFENSE_MAX}점 미만) 수비나 리바운드가 ${GLUE_ROLE_MIN}점 이상인 선수가 있으면`, pts: fmt(GLUE_BONUS) },
                { name: "볼은 하나", rule: `다섯 명 득점 합이 ${BALL_FREE_PTS}점을 넘으면 10점마다 (최대 −${BALL_MAX})`, pts: `−${BALL_PER_10}` },
              ].map((b) => (
                <div key={b.name} className="flex items-baseline gap-3 px-3 py-2">
                  <dt className="w-20 shrink-0 font-bold text-ink">{b.name}</dt>
                  <dd className="min-w-0 flex-1">{b.rule}</dd>
                  <dd className="tabular shrink-0 font-bold text-ink">{b.pts}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </section>
  );
}

/** 가산점 표기 "+0.5" · "−1.5" */
function bonusPoints(v: number): string {
  const abs = Math.abs(v);
  const t = Number.isInteger(abs) ? String(abs) : abs.toFixed(2).replace(/0$/, "");
  return `${v < 0 ? "−" : "+"}${t}`;
}

/** 가산점 (동문 케미·프라임 타임·우승 DNA·궂은일 담당 / 감점 볼은 하나) — 없으면 노릴 수 있는 것을 한 줄로 */
function BonusList({ bonuses, picked, official }: { bonuses: LineupBonus[]; picked: Picked[]; official: boolean }) {
  const nameOf = new Map(picked.map((p) => [p.c.id, p.c.nameKo]));
  return (
    <>
      <h3 className="mt-4 text-sub font-bold text-ink">가산점·케미</h3>
      {bonuses.length === 0 ? (
        <p className="mt-1 text-caption text-ink-3">없음 · 같은 학교 3명, 프라임 시즌 2명, 정규리그 1위 팀 선수, 궂은일 담당에게 붙어요</p>
      ) : (
        <ul className="mt-1.5 divide-y divide-line rounded-card border border-line">
          {bonuses.map((b) => (
            <li key={b.key} className="px-3 py-2">
              <p className="flex items-baseline gap-2 text-sub">
                <span className="font-bold text-ink">{b.label}</span>
                <span className="min-w-0 flex-1 truncate text-ink-2">{b.detail}</span>
                <span className="tabular shrink-0 font-bold text-ink">{bonusPoints(b.points)}</span>
              </p>
              <p className="mt-0.5 text-caption text-ink-3">
                {b.playerIds.map((id, i) => {
                  const c = picked.find((x) => x.c.id === id)?.c;
                  return (
                    <span key={id}>
                      {i > 0 && " · "}
                      <PlayerLink id={official ? id : null} season={c?.seasonCode} className="hit-y hover:underline">
                        {nameOf.get(id) ?? id}
                      </PlayerLink>
                    </span>
                  );
                })}
              </p>
              {b.key === "school" && <p className="mt-1 text-caption font-semibold text-ink">{schoolChemistryComment(b)}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

