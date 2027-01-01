"use client";
// 목록에서 방금 뺀 줄 자리에 잠깐 남는 "○○ 뺐어요 · 되돌리기" (2027-01-01). 누른 자리에 그대로 있어 목록이 밀리지 않는다.
// 사라지는 때는 부르는 쪽이 정한다(UNDO_MS).

/** 되돌릴 수 있는 시간 */
export const UNDO_MS = 7000;

export default function UndoRow({ text, label, onUndo }: { text: string; label: string; onUndo: () => void }) {
  return (
    <div className="flex min-h-12 w-full min-w-0 items-center gap-2">
      <p role="status" className="min-w-0 flex-1 truncate text-sub text-ink-2">
        {text}
      </p>
      <button
        type="button"
        // 누른 버튼이 사라지므로 키보드 위치를 여기로 옮긴다
        autoFocus
        onClick={onUndo}
        aria-label={label}
        className="focus-ring h-10 shrink-0 cursor-pointer rounded-control border border-line bg-surface px-3 text-sub font-semibold text-ink transition-colors duration-200 hover:bg-surface-2"
      >
        되돌리기
      </button>
    </div>
  );
}
