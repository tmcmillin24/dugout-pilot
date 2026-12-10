import { Choice, FieldRow } from './coaching-ui';

import { timerMinuteValues, timerSecondValues, type TimerDurationPickerProps } from './timer-duration-picker.shared';

export function TimerDurationPicker({ minutes, seconds, onMinutesChange, onSecondsChange }: TimerDurationPickerProps) {
  const options = (values: number[]) => values.map(value => ({ value: String(value), label: String(value) }));
  return <FieldRow>
    <Choice fill label="Minutes" value={String(minutes)} options={options(timerMinuteValues)} onChange={value => onMinutesChange(Number(value))} />
    <Choice fill label="Seconds" value={String(seconds)} options={options(timerSecondValues)} onChange={value => onSecondsChange(Number(value))} />
  </FieldRow>;
}
