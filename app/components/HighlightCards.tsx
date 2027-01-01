// 선수 상세 하이라이트 카드 3개 (피드백 3차 #6): 그 시즌 순위 1~10위 부문(lib/cardview seasonHighlights),
// 없으면 정규시즌 커리어 하이(careerHighlights). 계산은 lib/cardview — 여기서는 그리기만 한다.
// 모바일은 3개 가로, PC(1024px 이상)는 추이 그래프 오른쪽 좁은 열에 세로로 쌓는다.
// 데이터 숫자는 tabular, 1위만 팀 색 옅은 바탕(순위 칸과 같은 --rank-tint 규칙).
import type { Highlight } from "@/lib/cardview";
import { desaturate } from "@/lib/teams";

interface Props {
  title: string;
  items: Highlight[];
  teamPrimary: string;
  /** PC 에서도 가로 3칸 (선수 상세 시즌 탭, 2026-11-08) */
  row?: boolean;
}

/** "커리어 하이 · 득점"처럼 두 부분이면 폰에서는 부분마다 한 줄, 넓으면 한 줄로 */
function Lines({ text, className }: { text: string; className: string }) {
  return (
    <span className={`flex flex-col sm:flex-row sm:flex-wrap sm:gap-x-[0.3em] ${className}`}>
      {text.split(" · ").map((t, i) => (
        <span key={i} className="whitespace-nowrap">
          {i > 0 && <span className="hidden sm:inline">· </span>}
          {t}
        </span>
      ))}
    </span>
  );
}

export default function HighlightCards({ title, items, teamPrimary, row = false }: Props) {
  if (items.length === 0) return null;
  const tint = desaturate(teamPrimary, 0.2);
  return (
    <section aria-labelledby="highlight-title">
      <h3 id="highlight-title" className="mb-2 text-body font-bold text-ink">
        {title}
      </h3>
      <ul className={`tabular grid grid-cols-3 gap-2 ${row ? "" : "lg:grid-cols-1"}`}>
        {items.map((h) => (
          <li
            key={h.key}
            className="surface-card flex min-w-0 flex-col rounded-card px-3 py-2.5"
            style={
              h.rank === 1
                ? {
                    background: `color-mix(in srgb, ${tint} var(--rank-tint), var(--surface))`,
                    borderColor: `color-mix(in srgb, ${tint} var(--rank-border), var(--surface))`,
                  }
                : undefined
            }
          >
            <Lines text={h.title} className="text-sub font-semibold text-ink-2" />
            <span className="mt-1 text-h2 font-bold tracking-tight text-ink">
              {h.value}
              {/* 폰 3칸은 좁아 "23.2경기당" 처럼 붙어 꺾이므로 단위를 아래 줄로 */}
              <span className="block whitespace-nowrap text-caption font-medium text-ink-3 sm:ml-1 sm:inline">{h.unit}</span>
            </span>
            {h.note && <Lines text={h.note} className="mt-0.5 text-caption text-ink-3" />}
          </li>
        ))}
      </ul>
    </section>
  );
}
