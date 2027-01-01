import {
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';

/** Further than this between press and release, the person took it back. */
const MOVED_AWAY = 10;

/**
 * A PRESS THAT BEGAN ON A ROW OPENS THAT ROW.
 *
 * A group of the menu slides open for 320 ms and pushes what is under it down. A press in that time begins on
 * one row and ends over another, and the browser hands such a click to neither of them (to what holds both), so
 * nothing opened; with a finger it may be handed to the row that came under it. The rows still move: what is
 * remembered here is where the press began.
 */
export function useSteadyPress<T extends HTMLElement>() {
  const began = useRef<{ row: HTMLElement; x: number; y: number } | null>(null);
  return {
    onPointerDownCapture(event: ReactPointerEvent<T>) {
      const row = (event.target as Element).closest<HTMLElement>('a, button');
      began.current =
        row && event.button === 0
          ? { row, x: event.clientX, y: event.clientY }
          : null;
    },
    onClickCapture(event: ReactMouseEvent<T>) {
      const press = began.current;
      began.current = null;
      // A click with no press behind it is the keyboard's, or the one made below.
      if (!press || event.detail === 0) return;
      if (press.row.contains(event.target as Node)) return;
      const moved = Math.hypot(
        event.clientX - press.x,
        event.clientY - press.y,
      );
      if (moved > MOVED_AWAY) return;
      event.preventDefault();
      event.stopPropagation();
      press.row.click();
    },
  };
}
