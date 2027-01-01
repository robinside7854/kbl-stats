"use client";
// 선수 페이지 맨 아래 "다음에 볼 선수" (2026-12-07): 검색으로 들어온 사람이 검색창 말고도 다음 선수로 넘어가게.
// GA4 로 보니 다른 선수로 넘어가는 길이 검색창뿐이었다(4주 4,194회). 같은 팀 선수(최근 시즌 득점 순)·비슷한 선수 두 줄.
// 탭과 상관없이 늘 보인다. 계산은 서버(page.tsx) — 여기는 그리기와 클릭 기록만.
// GA4: next_player_click { player_no, place: teammates | similar }
import Link from "next/link";
import type { TeamColor } from "@/lib/types";
import { playerHref } from "@/lib/cardview";
import PlayerAvatar from "./PlayerAvatar";
import { trackEvent } from "./track";
import { FitLine } from "./MetaLine";
import { teamTightWords } from "@/lib/images";

export interface NextPlayer {
  id: string;
  nameKo: string;
  photoUrl: string | null;
  color: TeamColor;
  /** 이름 아래 한 줄 (예: "가드 · 14.2점", "24-25 DB") */
  sub: string;
  /** 링크에 붙일 시즌 (비슷한 선수는 그 시즌 카드로) */
  seasonCode?: number;
}

function Row({ title, place, players }: { title: string; place: "teammates" | "similar"; players: NextPlayer[] }) {
  if (players.length === 0) return null;
  return (
    <div className="min-w-0">
      <h3 className="text-body font-bold text-ink">{title}</h3>
      <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
        {players.map((p) => (
          <li key={`${p.id}-${p.seasonCode ?? ""}`} className="min-w-0">
            <Link
              href={playerHref(p.id, p.seasonCode)}
              onClick={() => trackEvent("next_player_click", { player_no: p.id, place })}
              className="focus-ring surface-card flex min-h-14 min-w-0 items-center gap-2 rounded-card px-2 py-2 transition-colors duration-200 hover:bg-surface-2"
            >
              <PlayerAvatar photoUrl={p.photoUrl} nameKo={p.nameKo} color={p.color} size={36} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate font-bold text-ink ${[...p.nameKo].length >= 8 ? "text-caption tracking-tighter" : "text-sub"}`}>{p.nameKo}</span>
                <FitLine items={p.sub.split(" · ").map(teamTightWords)} className="tabular text-caption text-ink-3" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PlayerNextLinks({ teamLabel, teammates, similar }: { teamLabel: string; teammates: NextPlayer[]; similar: NextPlayer[] }) {
  if (teammates.length === 0 && similar.length === 0) return null;
  return (
    <section aria-labelledby="next-players-title" className="mx-auto mt-10 max-w-page px-4">
      <h2 id="next-players-title" className="text-h2 font-bold">
        다음에 볼 선수
      </h2>
      <div className="mt-3 grid gap-6 lg:grid-cols-2">
        <Row title={`${teamLabel} 선수`} place="teammates" players={teammates} />
        <Row title="비슷한 선수" place="similar" players={similar} />
      </div>
    </section>
  );
}
