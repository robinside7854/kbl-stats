"use client";
// 화면을 덮는 창(경기 창·비교 검색 창·필터 시트)의 공통 동작 (2027-01-01 화면 점검 — 창마다 따로 만들어 두 곳에서 초점이 새던 것을 한 벌로).
//  - 열리면 창 안으로 초점(이미 안에 있으면 그대로), 뒤 화면 스크롤 잠금
//  - Tab 은 창 안에서만 돈다. 창 위에 뜬 도움말(다른 role="dialog")에 있을 때는 건드리지 않는다
//  - ESC 로 닫힘, 닫으면 창을 연 버튼으로 초점을 돌려준다
import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE =
  'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

export function useDialogFocus(
  open: boolean,
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  /** 초점을 돌려줄 버튼. 없으면 열기 직전에 초점이 있던 곳 */
  returnRef?: RefObject<HTMLElement | null>,
) {
  // 부모가 다시 그려도 열 때 한 번만 준비하도록 닫기 함수는 ref 로
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const returnTo = returnRef?.current ?? before;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const items = () =>
      [...(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0);
    if (!panelRef.current?.contains(document.activeElement)) items()[0]?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const panel = panelRef.current;
      const list = items();
      if (!panel || list.length === 0) return;
      const now = document.activeElement;
      const inside = panel.contains(now);
      if (!inside && now?.closest('[role="dialog"]')) return;
      const edge = e.shiftKey ? list[0] : list[list.length - 1];
      if (inside && now !== edge) return;
      e.preventDefault();
      (e.shiftKey ? list[list.length - 1] : list[0]).focus();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      returnTo?.focus({ preventScroll: true });
    };
  }, [open, panelRef, returnRef]);
}
