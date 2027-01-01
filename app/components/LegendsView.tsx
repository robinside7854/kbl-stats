"use client";
// 레전드 메뉴 첫 화면 "한눈에" (/legends, 2026-12-07). 값은 app/legends/page.tsx 가 빌드 때 끝내고 결과만 받는다.
// 묶음: 통산 1~3위(6부문 카드) → 한 경기 최다(6부문 1위) → 가장 많이 들어 올린 선수(우승·MVP·챔프전 MVP) → 외국 선수 명예의 전당(6명) → 추억의 팀.
// 묶음 제목 옆 "~ 보기"는 그 탭으로. GA4: legends_click {place: career·game·awards·foreign·teams, player_no?} (새 매개변수 없음)
import Link from "next/link";
import RecordsHeader from "./RecordsHeader";
import PlayerAvatar from "./PlayerAvatar";
import TeamLogo from "./TeamLogo";
import { IconChevronRight, IconTrophy } from "./icons";
import { trackEvent } from "./track";
import { FitLine } from "./MetaLine";
import { nameSize } from "@/lib/images";

export interface LegendRow {
  rank: number;
  id: string;
  nameKo: string;
  photoUrl: string | null;
  color: string;
  value: string;
  unit: string;
  sub: string;
}
export interface LegendGroup {
  key: string;
  label: string;
  href: string;
  rows: LegendRow[];
}
interface PastTeam {
  code: string;
  name: string;
  shortName: string;
  logoUrl: string | null;
  color: { primary: string; secondary: string; text: string };
  span: string;
  championships: number;
}

const colorOf = (c: string) => ({ primary: c, secondary: c, text: "#ffffff" });

function SectionHead({ id, title, href, more, place }: { id: string; title: string; href: string; more: string; place: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 id={id} className="text-h2 font-bold">{title}</h2>
      <Link href={href} onClick={() => trackEvent("legends_click", { place })} className="focus-ring link-shortcut shrink-0 px-1 text-sub">
        {more} <IconChevronRight size={16} />
      </Link>
    </div>
  );
}

/** 부문 카드: 제목(→ 그 부문 목록) + 1위 크게 + 2·3위 */
function GroupCard({ group, place }: { group: LegendGroup; place: string }) {
  return (
    <article className="surface-card tabular h-full rounded-container p-3">
      <h3>
        <Link
          href={group.href}
          onClick={() => trackEvent("legends_click", { place })}
          className="focus-ring -ml-1 inline-flex h-10 items-center gap-0.5 rounded-control px-1 text-body font-bold text-ink underline-offset-4 transition-colors duration-200 hover:underline"
        >
          {group.label}
          <IconChevronRight size={16} />
        </Link>
      </h3>
      {group.rows.length === 0 ? (
        <p className="mt-2 text-sub text-ink-3">기록이 없습니다</p>
      ) : (
        <ol>
          {group.rows.map((r, i) => (
            <li key={`${r.id}-${i}`}>
              <Link
                href={`/player/${r.id}`}
                onClick={() => trackEvent("legends_click", { place, player_no: r.id })}
                className="focus-ring -mx-1 flex min-h-12 min-w-0 items-center gap-2 rounded-control px-1 transition-colors duration-200 hover:bg-surface-2"
              >
                <span className={`w-4 shrink-0 text-center text-sub ${r.rank === 1 ? "font-black text-ink" : "font-semibold text-ink-3"}`}>{r.rank}</span>
                <PlayerAvatar photoUrl={r.photoUrl} nameKo={r.nameKo} color={colorOf(r.color)} size={i === 0 ? 40 : 32} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-semibold leading-tight text-ink ${nameSize(r.nameKo)}`}>{r.nameKo}</span>
                  <FitLine items={r.sub} className="text-caption text-ink-3" />
                </span>
                <span className={`shrink-0 text-right font-bold leading-tight tracking-tight text-ink ${i === 0 ? "text-lg" : "text-body"}`}>
                  {r.value}
                  <span className="ml-0.5 text-caption font-medium text-ink-3">{r.unit}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

/** 카드 줄: 폰은 옆으로 밀기, PC 는 3칸 격자 */
function CardRow({ groups, place }: { groups: LegendGroup[]; place: string }) {
  return (
    <ul className="-mx-4 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
      {groups.map((g) => (
        <li key={g.key} className="w-[16rem] shrink-0 snap-start md:w-auto">
          <GroupCard group={g} place={place} />
        </li>
      ))}
    </ul>
  );
}

export default function LegendsView({ scope, career, game, awards, hall, hallCount, pastTeams }: {
  scope: string;
  career: LegendGroup[];
  game: LegendGroup[];
  awards: LegendGroup[];
  hall: LegendRow[];
  hallCount: number;
  pastTeams: PastTeam[];
}) {
  return (
    <main className="mx-auto max-w-page px-4 pb-6 pt-5">
      <RecordsHeader tab="overview" scope={scope} />

      <section aria-labelledby="lg-career" className="mt-4">
        <SectionHead id="lg-career" title="통산 기록 1~3위" href="/records" more="통산 순위" place="career" />
        <CardRow groups={career} place="career" />
      </section>

      <section aria-labelledby="lg-game" className="mt-8">
        <SectionHead id="lg-game" title="한 경기 최다" href="/records/game" more="한 경기 최다" place="game" />
        <CardRow groups={game} place="game" />
      </section>

      <section aria-labelledby="lg-awards" className="mt-8">
        <SectionHead id="lg-awards" title="가장 많이 들어 올린 선수" href="/records/awards" more="수상 기록" place="awards" />
        <CardRow groups={awards} place="awards" />
      </section>

      <section aria-labelledby="lg-hall" className="mt-8">
        <SectionHead id="lg-hall" title={`외국 선수 명예의 전당 ${hallCount}명`} href="/records/foreign" more="전당 모두 보기" place="foreign" />
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {hall.map((m) => (
            <li key={m.id} className="min-w-0">
              <Link
                href={`/player/${m.id}`}
                onClick={() => trackEvent("legends_click", { place: "foreign", player_no: m.id })}
                className="focus-ring surface-card tabular flex h-full min-w-0 flex-col items-center gap-1 rounded-container px-2 pb-3 pt-3 text-center transition-colors duration-200 hover:bg-surface-2"
              >
                <PlayerAvatar photoUrl={m.photoUrl} nameKo={m.nameKo} color={colorOf(m.color)} size={56} />
                <span className="mt-1 block w-full truncate text-body font-semibold leading-tight text-ink">{m.nameKo}</span>
                <FitLine items={m.sub} className="w-full justify-center text-caption text-ink-3" />
                <span className="text-sub font-bold text-ink">
                  경기당 {m.value}
                  <span className="ml-0.5 text-caption font-medium text-ink-3">{m.unit}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="lg-teams" className="mt-8">
        <SectionHead id="lg-teams" title={`추억의 팀 ${pastTeams.length}개`} href="/records/teams" more="추억의 팀 보기" place="teams" />
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {pastTeams.map((t) => (
            <li key={t.code} className="min-w-0">
              <Link
                href={`/team/${t.code}`}
                onClick={() => trackEvent("team_select", { team_code: t.code, place: "legends" })}
                className="focus-ring surface-card flex h-full min-h-14 min-w-0 items-center gap-2 rounded-container px-3 py-2 transition-colors duration-200 hover:bg-surface-2"
              >
                <TeamLogo logoUrl={t.logoUrl} shortName={t.shortName} color={t.color} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sub font-semibold leading-tight text-ink">{t.name}</span>
                  <span className="tabular flex items-center gap-1 text-caption text-ink-3">
                    <span className="truncate">{t.span}</span>
                    {t.championships > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-ink" aria-label={`우승 ${t.championships}회`}>
                        <IconTrophy size={16} aria-hidden />
                        {t.championships}
                      </span>
                    )}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
