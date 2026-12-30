import { Choice } from './coaching-ui';
import { StyleSheet, View } from 'react-native';
import { ageGroupOptions, type TeamDivision } from '@/lib/coaching/team-division';
import { sportNames } from '@/lib/coaching/rules-context';

export type TeamDivisionDraft = { sport: TeamDivision['sport'] | ''; age: string };

const sportOptions = Object.entries(sportNames).map(([value, label]) => ({ value, label }));

export function TeamDivisionFields({ value, onChange, disabled }: {
  value: TeamDivisionDraft;
  onChange: (value: TeamDivisionDraft) => void;
  disabled?: boolean;
}) {
  const ages = value.age && !ageGroupOptions.some(option => option.value === value.age)
    ? [...ageGroupOptions, { value: value.age, label: value.age }]
    : ageGroupOptions;
  return <View style={styles.fields}>
    <View style={styles.field}>
      <Choice label="Sport" value={value.sport} options={sportOptions} disabled={disabled}
        onChange={sport => onChange({ ...value, sport: sport as TeamDivision['sport'] })} />
    </View>
    <View style={styles.field}>
      <Choice label="Age group" value={value.age} options={ages} disabled={disabled}
        onChange={age => onChange({ ...value, age })} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  field: { flexGrow: 1, flexBasis: 185, minWidth: 0 },
});
