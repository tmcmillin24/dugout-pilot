import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Sheet, c } from './coaching-ui';
import { Icon, palette, ui } from './app-ui';
import { drillGuide, drillInstructions, type DrillGuide } from '@/lib/coaching/drill-guide';

export type GuideSelection = {
  id?: string;
  name: string;
  where?: string;
  notes?: string;
  category?: string;
  kind?: string;
  assignment?: string;
  choices?: GuideSelection[];
  backTo?: GuideSelection;
};

export function DrillGuideSheet({ selection, onClose, onSelect }: {
  selection: GuideSelection | null;
  onClose: () => void;
  onSelect: (selection: GuideSelection) => void;
}) {
  const [query, setQuery] = useState('');
  const choices = selection?.choices?.filter(choice =>
    `${choice.name} ${choice.category ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  function choose(next: GuideSelection) {
    setQuery('');
    onSelect(next);
  }
  return <Sheet title={selection?.name ?? 'Drill guide'} open={!!selection} onClose={() => { setQuery(''); onClose(); }}>
    {selection?.choices ? <>
      {selection.choices.length > 8 && <TextInput accessibilityLabel="Search drill guides" placeholder="Search drills…" value={query} onChangeText={setQuery} style={ui.input} />}
      <View style={styles.results}>
        {choices?.map(choice => <Pressable key={choice.id ?? choice.name} accessibilityRole="button"
          onPress={() => choose({ ...choice, backTo: selection })} style={styles.result}>
          <View style={c.grow}>
            <Text style={ui.rowTitle}>{choice.name}</Text>
            {(choice.assignment || choice.category) && <Text style={c.small}>{choice.assignment ?? choice.category}</Text>}
          </View>
          <Icon name="arrow" size={16} />
        </Pressable>)}
      </View>
      {!choices?.length && <Text style={ui.body}>No drills match that search.</Text>}
    </> : selection && <>
      {selection.backTo && <Pressable accessibilityRole="button" onPress={() => { if (selection.backTo) choose(selection.backTo); }} style={styles.back}>
        <Icon name="back" size={15} /><Text style={ui.rowTitle}>Back to {selection.backTo.name.toLowerCase()}</Text>
      </Pressable>}
      <DrillDetails selection={selection} />
    </>}
  </Sheet>;
}

export function DrillDetails({ selection, children }: { selection: GuideSelection; children?: ReactNode }) {
  const guide = drillGuide(selection.id, selection.name, selection.kind);
  const steps = guide?.steps ?? drillInstructions(selection.notes);
  const sessionNotes = guide && selection.notes && !selection.notes.startsWith(guide.steps.join(' '))
    ? selection.notes : undefined;
  return <>
    {(selection.assignment || selection.where) && <Text style={c.small}>{[selection.assignment, selection.where].filter(Boolean).join(' · ')}</Text>}
    <GuideSection title="Run the drill">
      {steps.length ? steps.map((step, index) => <View key={index} style={styles.step}>
        <Text style={styles.stepNumber}>{index + 1}</Text>
        <Text style={[ui.body, c.grow]}>{step}</Text>
      </View>) : <Text style={ui.body}>No instructions were saved for this activity.</Text>}
    </GuideSection>
    {guide && <GuideNotes guide={guide} />}
    {sessionNotes && <GuideSection title="Plan notes"><Text style={ui.body}>{sessionNotes}</Text></GuideSection>}
    {children}
  </>;
}

function GuideNotes({ guide }: { guide: DrillGuide }) {
  const [expanded, setExpanded] = useState(false);
  return <>
    <GuideSection title="Equipment"><Text style={ui.body}>{guide.equipment.join(' · ')}</Text></GuideSection>
    <GuideSection title="Example rep"><Text style={ui.body}>{guide.example}</Text></GuideSection>
    <GuideSection title="Coaching cue"><Text style={ui.body}>{guide.cue}</Text></GuideSection>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)} style={styles.result}>
      <Text style={[ui.rowTitle, c.grow]}>Space and safety</Text><Icon name={expanded ? 'close' : 'plus'} size={16} />
    </Pressable>
    {expanded && <View style={c.stack}><Text style={ui.body}>{guide.setup}</Text><Text style={ui.body}>{guide.safety}</Text></View>}
  </>;
}

function GuideSection({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.section}><Text accessibilityRole="header" style={styles.heading}>{title}</Text>{children}</View>;
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  heading: { color: palette.ink, fontWeight: '800', fontSize: 15 },
  step: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  stepNumber: { width: 24, lineHeight: 24, borderRadius: 12, textAlign: 'center', backgroundColor: palette.badgeSurface, color: palette.ink, fontWeight: '800' },
  results: { borderWidth: 1, borderColor: palette.line, borderRadius: 12, backgroundColor: palette.panel, overflow: 'hidden' },
  result: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  back: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
