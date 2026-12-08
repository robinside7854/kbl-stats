"use client";
// 내 소식 맨 위 즐겨찾기 한 줄 (2026-12-08 사용자: 내 소식 첫 화면 정리). 큰 카드 6장 대신 작은 칩 한 줄(폰은 옆으로 밀기),
// 빼기·전체 목록은 내 계정(/me#me-favorites) 으로. 이름·사진은 우리 검색 색인(/search-index.json).
// GA4: players_shortcut {place: notifications, player_no} · 편집 링크 nav_click {menu: 즐겨찾기 편집, place: notifications} (새 매개변수 없음)
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { SearchEntry } from "@/lib/types";
import { IconChevronRight, IconStar } from "./icons";
import PlayerAvatar from "./PlayerAvatar";
import Skeleton from "./Skeleton";
import { useFavorites } from "./useFavorites";
import { loadSearchIndex } from "./useSearchIndex";
import { trackEvent } from "./track";

/** hideEmpty: 즐겨찾기가 없으면 아무것도 안 그림 (아래 빈 화면 안내와 겹치지 않게) */
export default function FavoritesStrip({ hideEmpty = false }: { hideEmpty?: boolean }) {
  const { list, ready } = useFavorites();
  const [index, setIndex] = useState<Map<string, SearchEntry> | null>(null);
  useEffect(() => {
    if (!ready || list.length === 0 || index) return;
    loadSearchIndex()
      .then((l) => setIndex(new Map(l.map((e) => [e.id, e]))))
      .catch(() => setIndex(new Map()));
  }, [ready, list.length, index]);
  const entries = useMemo(() => (index ? list.flatMap((id) => (index.get(id) ? [index.get(id)!] : [])) : []), [index, list]);
  const loading = !ready || (list.length > 0 && !index);
  if (hideEmpty && ready && list.length === 0) return null;

  return (
    <section aria-labelledby="notif-fav-title">
      <div className="flex items-center gap-2">
        <h2 id="notif-fav-title" className="flex flex-1 items-center gap-1.5 text-body font-bold text-ink">
          <IconStar size={16} filled className="text-[var(--grade-s)]" />
          즐겨찾기
          {entries.length > 0 && <span className="tabular text-sub font-medium text-ink-3">{entries.length}명</span>}
        </h2>
        {entries.length > 0 && (
          <Link
            href="/me#me-favorites"
            onClick={() => trackEvent("nav_click", { menu: "즐겨찾기 편집", place: "notifications" })}
            className="link-shortcut text-sub"
          >
            편집 <IconChevronRight size={16} />
          </Link>
        )}
      </div>
      {loading ? (
        <div className="mt-2 flex gap-2" aria-hidden>
          <Skeleton className="h-12 w-28" />
          <Skeleton className="h-12 w-28" />
          <Skeleton className="h-12 w-28" />
        </div>
      ) : entries.length === 0 ? (
        <p className="mt-1 text-sub text-ink-2">
          선수 페이지 별을 누르면 여기 모여요.{" "}
          <Link href="/players" className="link-shortcut">
            선수 찾기 <IconChevronRight size={16} />
          </Link>
        </p>
      ) : (
        <ul className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
          {entries.map((e) => (
            <li key={e.id} className="shrink-0">
              <Link
                href={`/player/${e.id}`}
                onClick={() => trackEvent("players_shortcut", { place: "notifications", player_no: e.id })}
                className="focus-ring surface-card flex min-h-12 items-center gap-2 rounded-control py-1.5 pl-1.5 pr-3 transition-colors duration-200 hover:bg-surface-2"
              >
                <PlayerAvatar photoUrl={e.photoUrl} nameKo={e.nameKo} color={{ primary: e.color.primary, secondary: e.color.primary, text: e.color.text }} size={32} />
                <span className="leading-tight">
                  <span className="block whitespace-nowrap text-sub font-semibold text-ink">{e.nameKo}</span>
                  <span className="block whitespace-nowrap text-caption text-ink-3">{e.team}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
