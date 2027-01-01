"use client";
// 내 계정 화면의 "54-0 내 기록" (2026-10-04): 판 수·최고 성적·전승 횟수 + 최근 라인업 목록(다시 보기 = 공유 주소, 지우기)
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GAME_HISTORY_LIMIT, type GameHistory, type GameRecord } from "@/lib/account";
import { fetchGameHistory, removeGameRecord } from "./account-client";
import { IconChevronRight, IconClose } from "./icons";
import Skeleton from "./Skeleton";
import UndoRow, { UNDO_MS } from "./UndoRow";
import { trackEvent } from "./track";

const VISIBLE = 5;
const BONUS_LABELS: Record<string, string> = { school: "동문 케미", prime: "프라임 타임", champion: "우승 DNA" };

function dateLabel(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getFullYear()).slice(2)}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

export default function GameHistoryCard() {
  const [history, setHistory] = useState<GameHistory | null | "error">(null);
  const [showAll, setShowAll] = useState(false);
  /** × 를 눌렀지만 아직 서버에서 지우지 않은 줄 (라인업 → 타이머). 되돌리면 서버에 아무 일도 없어 기록한 날짜가 그대로다 */
  const waiting = useRef(new Map<string, { timer: number; record: GameRecord }>());
  const [hidden, setHidden] = useState<readonly string[]>([]);

  useEffect(() => {
    let alive = true;
    fetchGameHistory().then((h) => alive && setHistory(h ?? "error"));
    return () => {
      alive = false;
    };
  }, []);

  // 화면을 떠나면 기다리던 것을 바로 지운다
  useEffect(() => {
    const map = waiting.current;
    const flush = () => [...map.values()].forEach(({ timer, record }) => {
      window.clearTimeout(timer);
      void commit(record);
    });
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
    // commit 은 ref 와 set 함수만 쓴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function commit(r: GameRecord) {
    waiting.current.delete(r.lineup);
    const h = await removeGameRecord(r.lineup);
    // 실패하면(h 없음) 줄이 다시 보인다
    if (h) {
      setHistory(h);
      trackEvent("game_record_delete", { wins: r.wins });
    }
    setHidden((l) => l.filter((x) => x !== r.lineup));
  }

  function remove(r: GameRecord) {
    setHidden((l) => [...l, r.lineup]);
    waiting.current.set(r.lineup, { record: r, timer: window.setTimeout(() => void commit(r), UNDO_MS) });
  }

  function undo(r: GameRecord) {
    const w = waiting.current.get(r.lineup);
    if (!w) return;
    window.clearTimeout(w.timer);
    waiting.current.delete(r.lineup);
    setHidden((l) => l.filter((x) => x !== r.lineup));
    trackEvent("game_record_undo", { wins: r.wins });
  }

  return (
    <section id="game-history" aria-labelledby="game-history-title" className="surface-card rounded-container p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="game-history-title" className="text-body font-bold">
          54-0 내 기록
        </h2>
        <Link href="/game#ranking" className="focus-ring link-shortcut text-sub">
          주간 순위
          <IconChevronRight size={16} />
        </Link>
      </div>
      {history === null ? (
        <div className="mt-2 space-y-2" aria-busy="true" aria-label="불러오는 중">
          <Skeleton className="h-12 rounded-card" />
          <Skeleton className="h-14 rounded-card" />
        </div>
      ) : history === "error" ? (
        <p className="mt-1 text-body text-ink-2">기록을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>
      ) : history.plays === 0 ? (
        <p className="mt-1 text-body text-ink-2">
          아직 기록이 없어요. 로그인한 채로 54-0을 끝까지 하면 여기에 쌓여요.{" "}
          <Link href="/game" className="link-shortcut">
            54-0 하러 가기 <IconChevronRight size={16} />
          </Link>
        </p>
      ) : (
        <>
          <dl className="tabular mt-2 grid grid-cols-3 gap-2 text-center">
            {[
              { label: "라인업", value: `${history.plays}개` },
              { label: "최고 성적", value: history.best === null ? "–" : `${history.best}-${54 - history.best}` },
              { label: "전승", value: `${history.perfect}번` },
            ].map((s) => (
              <div key={s.label} className="rounded-card bg-surface-2 px-2 py-2">
                <dt className="text-caption text-ink-3">{s.label}</dt>
                <dd className="text-h2 font-bold text-ink">{s.value}</dd>
              </div>
            ))}
          </dl>
          <ul className="mt-3 divide-y divide-line">
            {(showAll ? history.records : history.records.slice(0, VISIBLE)).map((r) => hidden.includes(r.lineup) ? (
              <li key={r.lineup} className="py-2">
                <UndoRow text={`${r.wins}-${54 - r.wins} 기록 지웠어요`} label={`${r.wins}-${54 - r.wins} 기록 되돌리기`} onUndo={() => undo(r)} />
              </li>
            ) : (
              <li key={r.lineup} className="flex items-center gap-2 py-2">
                <Link
                  href={`/game?l=${r.lineup}`}
                  className="focus-ring-inset -my-1 flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-control py-1 transition-colors duration-200 hover:bg-surface-2"
                >
                  <span className={`tabular w-14 shrink-0 text-right text-body font-bold ${r.wins === 54 ? "text-ink" : "text-ink-2"}`}>
                    {r.wins}-{54 - r.wins}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sub text-ink">{r.names.map((n) => n.replace(/ \S+$/u, "")).join(" · ")}</span>
                    <span className="tabular block truncate text-caption text-ink-3">
                      {dateLabel(r.playedAt)} · 전력 {r.rating.toFixed(1)}
                      {r.bonuses.length > 0 && ` · ${r.bonuses.map((b) => BONUS_LABELS[b] ?? b).join(", ")}`}
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => remove(r)}
                  aria-label={`${r.wins}-${54 - r.wins} 기록 지우기`}
                  className="focus-ring flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-control text-ink-3 transition-colors duration-200 hover:bg-surface-2 hover:text-ink"
                >
                  <IconClose size={16} />
                </button>
              </li>
            ))}
          </ul>
          {!showAll && history.records.length > VISIBLE && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="focus-ring mt-1 h-10 w-full cursor-pointer rounded-control border border-line bg-surface text-sub font-semibold text-ink transition-colors duration-200 hover:bg-surface-2"
            >
              더 보기 ({history.records.length - VISIBLE}개)
            </button>
          )}
          {history.plays > history.records.length && (
            <p className="mt-2 text-caption text-ink-3">최근 {GAME_HISTORY_LIMIT}개만 보여요.</p>
          )}
        </>
      )}
    </section>
  );
}
