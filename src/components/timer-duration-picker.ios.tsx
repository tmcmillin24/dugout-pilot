import { Host, Picker, Text as SwiftText } from '@expo/ui/swift-ui';
import { pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet, Text, View } from 'react-native';
import { ui } from './app-ui';
import { timerMinuteValues, timerSecondValues, type TimerDurationPickerProps } from './timer-duration-picker.shared';

export function TimerDurationPicker({ minutes, seconds, onMinutesChange, onSecondsChange }: TimerDurationPickerProps) {
  return <View style={styles.row}>
    <DurationWheel label="Minutes" value={minutes} options={timerMinuteValues} onChange={onMinutesChange} />
    <DurationWheel label="Seconds" value={seconds} options={timerSecondValues} onChange={onSecondsChange} />
  </View>;
}

function DurationWheel({ label, value, options, onChange }: {
  label: string;
  value: number;
  options: number[];
  onChange: (value: number) => void;
}) {
  return <View style={styles.column}>
    <Text style={ui.label} accessibilityElementsHidden>{label}</Text>
    <Host colorScheme="light" style={styles.wheel}>
      <Picker label={label} selection={value} onSelectionChange={onChange} modifiers={[pickerStyle('wheel')]}>
        {options.map(option => <SwiftText key={option} modifiers={[tag(option)]}>{String(option).padStart(2, '0')}</SwiftText>)}
      </Picker>
    </Host>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 12, width: '100%' },
  column: { flex: 1, maxWidth: 144, minWidth: 0, alignItems: 'center', overflow: 'hidden' },
  wheel: { height: 150, width: '100%' },
});
