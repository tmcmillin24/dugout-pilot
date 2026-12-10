export const timerMinuteValues = Array.from({ length: 181 }, (_, value) => value);
export const timerSecondValues = Array.from({ length: 60 }, (_, value) => value);

export type TimerDurationPickerProps = {
  minutes: number;
  seconds: number;
  onMinutesChange: (minutes: number) => void;
  onSecondsChange: (seconds: number) => void;
};

