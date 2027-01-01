// 글자가 단어 중간에서 잘리거나 엉뚱하게 두 줄이 되지 않게 하는 두 가지 (2027-01-01).
// FitLine: "팀 · 기간 · 경기 수" 같은 짧은 정보 한 줄. 자리가 모자라면 뒤 항목부터 통째로 빠진다(말줄임·두 줄 없음) → 중요한 것을 앞에.
// Nb: 여러 줄이 될 수 있는 글. "26-27"·"3점(36.4%)" 같은 덩어리와 " · " 사이 항목이 중간에서 갈라지지 않고 항목 사이에서만 줄이 바뀐다.
import { Fragment } from "react";

const SEP = " · ";

export function FitLine({ items, className = "" }: { items: string | readonly (string | null | false | undefined)[]; className?: string }) {
  const list = (typeof items === "string" ? items.split(SEP) : items).filter((x): x is string => !!x);
  return (
    <span className={`fit-line ${className}`}>
      {list.map((t, i) => (
        <span key={i}>{i > 0 ? `· ${t}` : t} </span>
      ))}
    </span>
  );
}

/** 이 길이까지는 " · " 사이 항목을 한 덩어리로 (더 길면 그 안의 낱말 단위) */
const PIECE_MAX = 20;
/** 붙임표·괄호·빗금 때문에 브라우저가 중간을 끊는 낱말 */
const BREAKABLE = /[-–~(/·]/u;

function Words({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\s+)/u).map((w, i) =>
        w.length > 1 && w.length <= PIECE_MAX && BREAKABLE.test(w) ? (
          <span key={i} className="whitespace-nowrap">
            {w}
          </span>
        ) : (
          <Fragment key={i}>{w}</Fragment>
        ),
      )}
    </>
  );
}

export function Nb({ text }: { text: string }) {
  const pieces = text.split(SEP);
  if (pieces.length === 1) return <Words text={text} />;
  return (
    <>
      {pieces.map((p, i) => {
        const t = i < pieces.length - 1 ? `${p} ·` : p;
        return (
          <Fragment key={i}>
            {i > 0 && " "}
            {t.length <= PIECE_MAX + 2 ? <span className="whitespace-nowrap">{t}</span> : <Words text={t} />}
          </Fragment>
        );
      })}
    </>
  );
}
