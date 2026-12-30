import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import type { ScrollViewProps } from 'react-native';

const revealAtTop = 12;
const directionThreshold = 16;

export function useTabBarScroll(enabled: boolean, barHeight: number, onScroll: ScrollViewProps['onScroll']) {
  const [hidden, setHidden] = useState(false);
  const focused = useRef(false);
  const movement = useRef({ offset: 0, viewport: 0, travel: 0, hidden: false });

  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    focused.current = true;
    movement.current = { offset: 0, viewport: 0, travel: 0, hidden: false };
    setHidden(false);
    return () => { focused.current = false; };
  }, [enabled]));

  const handleScroll: NonNullable<ScrollViewProps['onScroll']> = event => {
    onScroll?.(event);
    if (!focused.current || !enabled) return;

    const { contentOffset, contentSize, layoutMeasurement, contentInset } = event.nativeEvent;
    const viewport = layoutMeasurement.height;
    const top = contentInset?.top ?? 0;
    const range = Math.max(0, contentSize.height - viewport + top + (contentInset?.bottom ?? 0));
    const offset = Math.min(range, Math.max(0, contentOffset.y + top));
    const current = movement.current;
    const delta = offset - current.offset;
    const resized = current.viewport !== viewport;
    current.offset = offset;
    current.viewport = viewport;

    // Ignore position corrections when the scroll area grows or shrinks.
    if (resized) current.travel = 0;
    if (offset <= revealAtTop || range <= directionThreshold * 2) {
      current.travel = 0;
      if (current.hidden) {
        current.hidden = false;
        setHidden(false);
      }
      return;
    }
    // Ignore scrolling that only exposes the reserved footer space on a short page.
    if (resized || delta === 0 || (!current.hidden && range <= barHeight + directionThreshold * 2)) return;

    current.travel = Math.sign(delta) === Math.sign(current.travel) ? current.travel + delta : delta;
    if (Math.abs(current.travel) < directionThreshold) return;
    const hide = current.travel > 0;
    current.travel = 0;
    if (hide !== current.hidden) {
      current.hidden = hide;
      setHidden(hide);
    }
  };

  return { onScroll: enabled ? handleScroll : onScroll, hidden };
}
