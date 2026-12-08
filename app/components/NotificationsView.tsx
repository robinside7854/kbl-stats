"use client";
// 알림함 화면 (2026-10-08): 날짜별 소식 목록, 새 소식은 파란 점. 화면을 열면 모두 읽은 것으로(파란 점은 이번에 본 동안 유지).
// 2026-12-08 사용자 "내 소식 첫 화면 정리": 즐겨찾기는 칩 한 줄(FavoritesStrip, 빼기는 내 계정) → 알림(설명 한 줄) 바로,
//   소식은 처음 NOTIF_FIRST_ITEMS 개 + "이전 소식 N개 더 보기"(filter_change notifications list=more), 받을 소식 설정은 맨 아래.
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import FavoritesStrip from "./FavoritesStrip";
import { enabledLoginProviders } from "@/lib/account";
import { gameDayLabel } from "@/lib/games";
import { NOTIF_KIND_LABEL, NOTIF_WINDOW_DAYS, type NotifItem } from "@/lib/notifications";
import { IconChevronRight } from "./icons";
import NotifKindSettings from "./NotifKindSettings";
import Skeleton from "./Skeleton";
import { trackEvent, trackFilters } from "./track";
import { useNotifications } from "./useNotifications";

/** 처음 보이는 소식 수 (날짜 묶음을 자르지 않고 이 수를 넘는 첫 날까지) */
const NOTIF_FIRST_ITEMS = 10;

export default function NotificationsView() {
  const [all, setAll] = useState(false);
  const { prefs, mine, seenSet, seenReady, markAllRead, loaded, subscribed, favorites, teams, seasonCode } = useNotifications();
  // 이번에 열었을 때 새 소식이던 것 (읽음 처리 뒤에도 파란 점을 남긴다)
  const freshRef = useRef<Set<string> | null>(null);
  const [, force] = useState(0);
  useEffect(() => {
    if (!loaded || !seenReady || mine.length === 0 || freshRef.current) return;
    freshRef.current = new Set(mine.filter((it) => !seenSet.has(it.id)).map((it) => it.id));
    force((n) => n + 1);
    markAllRead();
  }, [loaded, seenReady, mine, seenSet, markAllRead]);

  const byDate = useMemo(() => {
    const m = new Map<string, NotifItem[]>();
    for (const it of mine) m.set(it.date, [...(m.get(it.date) ?? []), it]);
    return [...m.entries()];
  }, [mine]);
  // 처음엔 소식 NOTIF_FIRST_ITEMS 개를 채울 때까지의 날짜만
  const shownDates = useMemo(() => {
    if (all) return byDate;
    const out: typeof byDate = [];
    let n = 0;
    for (const d of byDate) {
      if (n >= NOTIF_FIRST_ITEMS) break;
      out.push(d);
      n += d[1].length;
    }
    return out;
  }, [byDate, all]);
  const hiddenCount = mine.length - shownDates.reduce((a, [, items]) => a + items.length, 0);

  const loginOn = enabledLoginProviders().length > 0;
  const fresh = freshRef.current ?? new Set<string>();

  return (
    <>
      <h1 className="text-h1 font-black">내 소식</h1>
      <div className="mt-4 empty:hidden">
        <FavoritesStrip hideEmpty={loaded && !subscribed} />
      </div>
      <div className="mt-6 flex flex-wrap items-baseline gap-x-2">
        <h2 className="text-h2 font-bold">알림</h2>
        <p className="tabular text-sub text-ink-3">
          최근 {NOTIF_WINDOW_DAYS}일 · 선수 {favorites.length}명 · 응원팀 {teams.length}팀
        </p>
      </div>

      {!loaded ? (
        <div className="mt-5 space-y-2" aria-hidden>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : !subscribed ? (
        <div className="surface-card mt-5 rounded-container p-5">
          <p className="text-body font-bold text-ink">아직 받을 소식이 없어요</p>
          <p className="mt-1 text-sub text-ink-2">선수 페이지에서 별을 눌러 즐겨찾기하면 그 선수 기록·커리어 하이·순위·생일을 알려 드려요.</p>
          <div className="mt-3 flex flex-wrap gap-x-4">
            <Link href="/players" className="link-shortcut">
              선수 찾기 <IconChevronRight size={16} />
            </Link>
            {loginOn && (
              <Link href="/me" className="link-shortcut" onClick={() => trackEvent("login_prompt_click", { place: "notifications" })}>
                로그인하고 응원팀 고르기 <IconChevronRight size={16} />
              </Link>
            )}
          </div>
        </div>
      ) : mine.length === 0 ? (
        <div className="surface-card mt-5 rounded-container p-5">
          <p className="text-body font-bold text-ink">최근 {NOTIF_WINDOW_DAYS}일 동안 새 소식이 없어요</p>
          <p className="mt-1 text-sub text-ink-2">
            즐겨찾기한 선수나 응원팀이 경기를 치르면 여기에 쌓여요.{prefs.off.length > 0 ? " 꺼 둔 종류는 보이지 않아요." : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-4">
            {seasonCode !== null && (
              <Link href={`/season/${seasonCode}/schedule`} className="link-shortcut">
                다음 경기 일정 보기 <IconChevronRight size={16} />
              </Link>
            )}
            <Link href="/players" className="link-shortcut">
              즐겨찾기할 선수 찾기 <IconChevronRight size={16} />
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-5">
          {shownDates.map(([date, items]) => (
            <section key={date} aria-label={gameDayLabel(date)}>
              <h2 className="mb-2 text-sub font-bold text-ink-2">{gameDayLabel(date)}</h2>
              <ul className="surface-card divide-y divide-line overflow-hidden rounded-container">
                {items.map((it) => (
                  <li key={it.id}>
                    <Link
                      href={it.href}
                      onClick={() => trackEvent("notif_click", { kind: it.kind })}
                      className="focus-ring-inset flex min-h-12 items-start gap-3 px-4 py-3 transition-colors duration-200 hover:bg-surface-2"
                    >
                      {/* deslop-ignore-next-line 19 */}
                      <span aria-hidden className={`mt-2 h-2 w-2 shrink-0 rounded-full ${fresh.has(it.id) ? "bg-series-1" : "bg-transparent"}`} />
                      <span className="min-w-0 flex-1">
                        <span className="text-caption font-semibold text-ink-3">
                          {NOTIF_KIND_LABEL[it.kind]}
                          {fresh.has(it.id) && <span className="sr-only"> · 새 소식</span>}
                        </span>
                        <span className="block text-body font-bold leading-snug text-ink break-keep">{it.title}</span>
                        {it.body && <span className="mt-0.5 block text-sub text-ink-2 break-keep">{it.body}</span>}
                        {it.feat?.context?.map((c) => (
                          <span key={c} className="tabular mt-0.5 block text-caption font-semibold text-ink-2 break-keep">
                            {c}
                          </span>
                        ))}
                        {it.feat?.prev && <span className="tabular mt-0.5 block text-caption text-ink-3 break-keep">{it.feat.prev}</span>}
                      </span>
                      <IconChevronRight size={16} className="mt-1.5 shrink-0 text-ink-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => {
                trackFilters("notifications", { list: "more" });
                setAll(true);
              }}
              className="focus-ring h-11 w-full cursor-pointer rounded-control border border-line bg-surface text-body font-semibold text-ink transition-colors duration-200 hover:bg-surface-2"
            >
              이전 소식 {hiddenCount}개 더 보기
            </button>
          )}
        </div>
      )}
      {subscribed && (
        <div className="mt-6">
          <NotifKindSettings prefs={prefs} />
        </div>
      )}
      {loaded && subscribed && teams.length === 0 && loginOn && (
        <p className="mt-5 text-sub text-ink-2">
          <Link href="/me" className="link-shortcut" onClick={() => trackEvent("login_prompt_click", { place: "notifications" })}>
            로그인하고 응원팀을 고르면 경기 결과도 와요 <IconChevronRight size={16} />
          </Link>
        </p>
      )}
    </>
  );
}
