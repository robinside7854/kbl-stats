// 등급 글자 칩: 54-0 종합 등급(score — 뽑은 뒤 결과 화면에서만, 고를 때는 숨긴다)·드래프트 동기 비교 등급(grade, size lg)
import { overallGrade, type Grade } from "@/lib/metrics";
import { gradeTone } from "@/lib/teams";
import type { TeamColor } from "@/lib/types";
import type { ThemeColors } from "./useThemeColors";

export default function GradeChip({
  score,
  grade: given,
  label = "종합 등급",
  size = "sm",
  color,
  colors,
}: {
  score?: number;
  grade?: Grade;
  label?: string;
  size?: "sm" | "lg";
  color: TeamColor;
  colors: ThemeColors;
}) {
  const grade = given ?? overallGrade(score);
  const tone = gradeTone(grade, color, colors);
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-control border font-black ${size === "lg" ? "h-8 min-w-8 px-1.5 text-body" : "h-5 min-w-5 px-1 text-caption"}`}
      style={{ background: tone.bg, color: tone.ink, borderColor: tone.border }}
      role="img"
      aria-label={`${label} ${grade}`}
    >
      {grade}
    </span>
  );
}
