type TimerState = { phase: number; deadline: number | null; seconds: number };

export function advanceExpiredPracticeTimer(
  timer: TimerState,
  phases: readonly { duration: number }[],
  now: number,
): TimerState | null {
  if (timer.deadline === null || timer.deadline > now) return null;
  const next = phases[timer.phase + 1];
  return next
    ? { phase: timer.phase + 1, deadline: null, seconds: next.duration * 60 }
    : { phase: timer.phase, deadline: null, seconds: 0 };
}
