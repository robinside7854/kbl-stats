"use client";
// 즐겨찾기 — 2026-12-08 내 계정(/me)에도 같은 목록. 2026-12-07 내 소식(/notifications) 위쪽으로 합침(옛 /favorites 화면, 2026-10-17 사용자: 홈 가운데 줄 대신 헤더 별 버튼으로 따로 보기). 옛 홈 FavoritesStrip.
// 목록은 useFavorites(이 브라우저 + 로그인하면 계정), 이름·사진·팀 색은 우리 정적 파일 /search-index.json 에서 찾는다.
// GA4: 별 해제 favorite_remove·되돌리기 favorite_undo(player_no), 들어오는 길은 헤더 nav_click menu=즐겨찾기 place=top
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { playerHref } from "@/lib/cardview";
import { withRemoved, type RemovedFavorite } from "@/lib/favorites";
import { searchSpanLabel } from "@/lib/search";
import { teamShortLabel } from "@/lib/images";
import type { SearchEntry } from "@/lib/types";
import { IconChevronRight, IconStar } from "./icons";
import PlayerAvatar from "./PlayerAvatar";
import Skeleton from "./Skeleton";
import UndoRow, { UNDO_MS } from "./UndoRow";
import { useFavorites } from "./useFavorites";
import { loadSearchIndex } from "./useSearchIndex";
import { trackEvent, trackFilters } from "./track";

/** key: 같은 선수를 뺐다 되돌렸다 또 뺐을 때 앞 타이머가 새 줄을 지우지 않게 */
type Removed = RemovedFavorite & { key: number };

/** 처음 보이는 수 (내 소식 화면 위쪽이라 길어지지 않게) */
const VISIBLE = 6;

/** screen: GA 화면 이름(내 소식 notifications · 내 계정 me), titleId: 제목 id (한 화면에 하나) — 2026-12-08 내 계정에도 */
export default function FavoritesView({ screen = "notifications", titleId = "favorites-title" }: { screen?: string; titleId?: string }) {
  const [all, setAll] = useState(false);
  const { list, ready, toggle, restore } = useFavorites();
  /** 방금 뺀 선수들 (뺀 순서) — 잠깐 그 자리에 "되돌리기"를 남긴다 */
  const [removed, setRemoved] = useState<Removed[]>([]);
  const seq = useRef(0);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, []);

  function remove(id: string) {
    const r = { id, index: list.indexOf(id), key: seq.current++ };
    toggle(id);
    trackEvent("favorite_remove", { player_no: id });
    setRemoved((rs) => [...rs.filter((x) => x.id !== id), r]);
    timers.current.push(window.setTimeout(() => setRemoved((rs) => rs.filter((x) => x.id !== id || x.key !== r.key)), UNDO_MS));
  }

  function undo(r: Removed) {
    restore(r);
    trackEvent("favorite_undo", { player_no: r.id });
    // 나중에 뺀 선수들의 자리는 이 선수가 돌아온 만큼 한 칸 밀린다
    setRemoved((rs) => {
      const at = rs.indexOf(r);
      return rs.flatMap((x, i) => (x === r ? [] : i > at && x.index >= r.index ? [{ ...x, index: x.index + 1 }] : [x]));
    });
  }

  const [index, setIndex] = useState<Map<string, SearchEntry> | null>(null);
  useEffect(() => {
    if (!ready || list.length === 0 || index) return;
    loadSearchIndex()
      .then((l) => setIndex(new Map(l.map((e) => [e.id, e]))))
      .catch(() => setIndex(new Map()));
  }, [ready, list.length, index]);

  const loading = !ready || (list.length + removed.length > 0 && !index);
  const count = index ? list.filter((id) => index.has(id)).length : 0;
  const entries = index ? withRemoved(list, removed).map((id) => index.get(id)).filter((e): e is SearchEntry => !!e) : [];

  return (
    <>
      <h2 id={titleId} className="flex items-center gap-2 text-h2 font-bold">
        <IconStar size={20} filled className="text-[var(--grade-s)]" />
        즐겨찾기
        {count > 0 && <span className="text-body font-medium text-ink-3">{count}명</span>}
      </h2>
      {loading ? (
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <Skeleton className="h-16 w-full" />
            </li>
          ))}
        </ul>
      ) : entries.length === 0 ? (
        <div className="surface-card mt-3 rounded-container p-4">
          <p className="text-body text-ink">아직 즐겨찾기한 선수가 없어요.</p>
          <p className="mt-1 text-sub text-ink-3">선수 페이지 이름 옆 별을 누르면 여기 모여요.</p>
          <Link href="/players" className="focus-ring link-shortcut mt-1">
            선수 찾아보기
            <IconChevronRight size={16} />
          </Link>
        </div>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(all ? entries : entries.slice(0, VISIBLE)).map((e) => {
            const gone = removed.find((r) => r.id === e.id && !list.includes(r.id));
            if (gone)
              return (
                <li key={e.id} className="flex min-h-16 items-center rounded-container border border-dashed border-line px-3">
                  <UndoRow text={`${e.nameKo} 뺐어요`} label={`${e.nameKo} 즐겨찾기 되돌리기`} onUndo={() => undo(gone)} />
                </li>
              );
            return (
            <li key={e.id} className="surface-card flex min-h-16 items-center rounded-container">
              <Link href={playerHref(e.id)} className="focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-container py-2 pl-3 transition-colors duration-200 hover:bg-surface-2">
                <PlayerAvatar photoUrl={e.photoUrl} nameKo={e.nameKo} color={{ primary: e.color.primary, secondary: e.color.primary, text: e.color.text }} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-bold text-ink">{e.nameKo}</span>
                  <span className="block truncate text-sub text-ink-3">
                    {teamShortLabel(e.team)} · {searchSpanLabel(e)}
                  </span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => remove(e.id)}
                aria-label={`${e.nameKo} 즐겨찾기 해제`}
                className="focus-ring mr-1 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-control text-[var(--grade-s)] transition-colors duration-200 hover:bg-surface-2"
              >
                <IconStar size={20} filled />
              </button>
            </li>
            );
          })}
        </ul>
      )}
      {!loading && !all && entries.length > VISIBLE && (
        <button
          type="button"
          onClick={() => {
            setAll(true);
            trackFilters(screen, { favorites: "more" });
          }}
          className="focus-ring mt-2 flex h-11 w-full cursor-pointer items-center justify-center rounded-control border border-line text-sub font-semibold text-ink-2 transition-colors duration-200 hover:bg-surface-2"
        >
          {entries.length - VISIBLE}명 더 보기
        </button>
      )}
    </>
  );
}
