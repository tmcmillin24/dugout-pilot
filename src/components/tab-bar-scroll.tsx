import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useRef } from 'react';
import type { ScrollViewProps } from 'react-native';

export const TabBarScrollContext = createContext<{
  hidden: boolean;
  barHeight: number;
  setHidden: (hidden: boolean) => void;
} | null>(null);

const revealAtTop = 12;
const directionThreshold = 16;

export function useTabBarScroll(enabled: boolean, onScroll: ScrollViewProps['onScroll']) {
  const tabs = useContext(TabBarScrollContext);
  const setHidden = tabs?.setHidden;
  const focused = useRef(false);
  const movement = useRef({ offset: 0, viewport: 0, travel: 0, hidden: false });

  useFocusEffect(useCallback(() => {
    if (!setHidden || !enabled) return;
    focused.current = true;
    movement.current = { offset: 0, viewport: 0, travel: 0, hidden: false };
    setHidden(false);
    return () => { focused.current = false; };
  }, [enabled, setHidden]));

  const handleScroll: NonNullable<ScrollViewProps['onScroll']> = event => {
    onScroll?.(event);
    if (!focused.current || !enabled || !tabs) return;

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
        tabs.setHidden(false);
      }
      return;
    }
    // A short page would stop scrolling as soon as the bar disappears.
    if (resized || delta === 0 || (!current.hidden && range <= tabs.barHeight + directionThreshold * 2)) return;

    current.travel = Math.sign(delta) === Math.sign(current.travel) ? current.travel + delta : delta;
    if (Math.abs(current.travel) < directionThreshold) return;
    const hide = current.travel > 0;
    current.travel = 0;
    if (hide !== current.hidden) {
      current.hidden = hide;
      tabs.setHidden(hide);
    }
  };

  return { onScroll: setHidden && enabled ? handleScroll : onScroll, hidden: enabled && tabs?.hidden === true };
}
