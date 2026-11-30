import { Choice } from './coaching-ui';
import { ResponsiveColumns } from './responsive-columns';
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
  return <ResponsiveColumns minimum={220}>
    <Choice label="Sport" value={value.sport} options={sportOptions} disabled={disabled}
      onChange={sport => onChange({ ...value, sport: sport as TeamDivision['sport'] })} />
    <Choice label="Age group" value={value.age} options={ages} disabled={disabled}
      onChange={age => onChange({ ...value, age })} />
  </ResponsiveColumns>;
}
