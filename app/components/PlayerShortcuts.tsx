"use client";
// 선수 탭 검색창 아래 바로 가기 (2026-12-07 사용자: 선수 메뉴 첫 화면 정리). 검색 전에 바로 누를 수 있게
// 최근 경기 활약(/search-hot.json, 마지막 경기일 득점 상위) · 즐겨찾기(이 브라우저) · 최근 본 선수(이 브라우저) 줄. 없는 줄은 안 그린다.
// 이름·사진은 우리 검색 색인(/search-index.json). GA4: players_shortcut {place: hot·favorite·recent, player_no} (새 매개변수 없음)
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { SearchEntry } from "@/lib/types";
import { gameDayLabel } from "@/lib/games";
import { loadSearchIndex } from "./useSearchIndex";
import { loadHot } from "./PlayerSearch";
import { loadRecentPlayers } from "./recent-players";
import { useFavorites } from "./useFavorites";
import PlayerAvatar from "./PlayerAvatar";
import { trackEvent } from "./track";

type Place = "hot" | "favorite" | "recent";
interface Row {
  place: Place;
  title: string;
  items: { entry: SearchEntry; line?: string }[];
}

/** 줄마다 최대 8명 (폰은 옆으로 밀기) */
const MAX = 8;

export default function PlayerShortcuts() {
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [hot, setHot] = useState<{ date: string | null; players: { id: string; line: string }[] } | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const { list: favorites } = useFavorites();
  useEffect(() => {
    setRecent(loadRecentPlayers());
    loadSearchIndex().then(setEntries, () => setEntries([]));
    loadHot().then(setHot, () => {});
  }, []);

  const rows = useMemo<Row[]>(() => {
    if (!entries) return [];
    const byId = new Map(entries.map((e) => [e.id, e]));
    const pick = (ids: readonly string[]) => ids.flatMap((id) => (byId.get(id) ? [{ entry: byId.get(id)! }] : [])).slice(0, MAX);
    const out: Row[] = [];
    const hotItems = (hot?.players ?? []).flatMap((p) => (byId.get(p.id) ? [{ entry: byId.get(p.id)!, line: p.line }] : []));
    if (hotItems.length > 0) out.push({ place: "hot", title: hot?.date ? `${gameDayLabel(hot.date)} 경기 활약` : "최근 경기 활약", items: hotItems });
    const fav = pick(favorites);
    if (fav.length > 0) out.push({ place: "favorite", title: "즐겨찾기", items: fav });
    const rec = pick(recent);
    if (rec.length > 0) out.push({ place: "recent", title: "최근 본 선수", items: rec });
    return out;
  }, [entries, hot, favorites, recent]);

  if (rows.length === 0) return null;
  return (
    <div className="mt-4 space-y-3">
      {rows.map((row) => (
        <section key={row.place} aria-label={row.title}>
          <h2 className="text-sub font-semibold text-ink-2">{row.title}</h2>
          <ul className="-mx-4 mt-1.5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
            {row.items.map(({ entry: e, line }) => (
              <li key={e.id} className="shrink-0">
                <Link
                  href={`/player/${e.id}`}
                  onClick={() => trackEvent("players_shortcut", { place: row.place, player_no: e.id })}
                  className="focus-ring surface-card flex min-h-12 items-center gap-2 rounded-control py-1.5 pl-1.5 pr-3 transition-colors duration-200 hover:bg-surface-2"
                >
                  <PlayerAvatar photoUrl={e.photoUrl} nameKo={e.nameKo} color={{ primary: e.color.primary, secondary: e.color.primary, text: e.color.text }} size={32} />
                  <span className="leading-tight">
                    <span className="block whitespace-nowrap text-sub font-semibold text-ink">{e.nameKo}</span>
                    <span className="tabular block whitespace-nowrap text-caption text-ink-3">{line ?? e.team}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
