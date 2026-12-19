import { Feather } from '@react-native-vector-icons/feather';
import { useState } from 'react';
import { Image, Platform, Pressable, Switch, Text, TextInput, View } from 'react-native';

import { normalizeDigits, parseAmount, type Ledger } from '../dashboard/ledger';
import { useLedger } from '../dashboard/LedgerProvider';
import { useLanguage } from '../i18n/LanguageProvider';
import { permit } from '../investments/notifications';
import { check, today } from '../investments/model';
import { Action } from '../signature/SignatureDetails';
import { useAppTheme } from '../theme/AppThemeProvider';
import { useDreamStyles } from './Cards';
import { allocate, available, categories, icons, priorities, saveDream, sources, type Dream, type Terms } from './model';

export function Choices<T extends string>({ values, value, select }: {
  values: readonly T[]; value: T; select: (v: T) => void;
}) {
  const s = useDreamStyles();
  const { translateLabel: text } = useLanguage();
  return <View style={s.chips}>{values.map(item => (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: item === value }} key={item}
      style={[s.chip, value === item && s.picked]} onPress={() => select(item)}>
      <Text style={value === item ? s.white : s.bold}>{text(item)}</Text>
    </Pressable>
  ))}</View>;
}

function Input({ label, value, change, numeric, date, long }: {
  label: string; value: string; change: (v: string) => void; numeric?: boolean; date?: boolean; long?: boolean;
}) {
  const { translateLabel: text } = useLanguage();
  const s = useDreamStyles();
  const { colors, mode } = useAppTheme();
  return <View style={s.field}>
    <Text style={s.caption}>{text(label)}</Text>
    <TextInput accessibilityLabel={text(label)} keyboardAppearance={mode} style={s.input} value={value}
      onChangeText={change} multiline={long} maxLength={long ? 500 : numeric ? 12 : date ? 10 : 80}
      inputMode={numeric ? 'decimal' : 'text'} placeholder={date ? 'YYYY-MM-DD' : numeric ? '0.00' : undefined}
      placeholderTextColor={colors.placeholder} />
  </View>;
}

function amount(input: string) {
  const result = parseAmount(input.trim() || '0');
  check(result !== null, 'Enter a valid amount.');
  return result;
}

export function useDreamSave(ledger: Ledger, close: () => void) {
  const { saveLedger } = useLedger();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function commit(build: () => Ledger, permission = false) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const updated = build();
      if (permission) await permit();
      await saveLedger(updated, ledger);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save changes.');
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, commit };
}

async function pickCover() {
  const picker = await import('expo-image-picker');
  const result = await picker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [2, 1] });
  if (result.canceled) return;
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const { uri, width, height } = result.assets[0];
  const w = Math.min(width, 2 * height);
  const h = Math.floor(w / 2);
  const image = await ImageManipulator.manipulate(uri).crop({
    originX: Math.floor((width - w) / 2), originY: Math.floor((height - h) / 2), width: w, height: h,
  }).resize({ width: Math.min(w, 520) }).renderAsync();
  const { base64 } = await image.saveAsync({ base64: true, format: SaveFormat.JPEG, compress: 0.68 });
  check(base64 && base64.length < 150000, 'Choose a smaller image.');
  return 'data:image/jpeg;base64,' + base64;
}

type FormProps = { ledger: Ledger; save: ReturnType<typeof useDreamSave> };

export function DreamForm({ ledger, goal, save }: FormProps & { goal?: Dream }) {
  const s = useDreamStyles();
  const { colors } = useAppTheme();
  const { translateLabel: text, formatAmount: money } = useLanguage();
  const [name, setName] = useState(goal?.name ?? '');
  const [description, setDescription] = useState(goal?.description ?? '');
  const [category, setCategory] = useState(goal?.category ?? 'Personal Dream');
  const [icon, setIcon] = useState<Terms['icon']>(goal?.icon ?? 'star');
  const [cover, setCover] = useState(goal?.cover);
  const [picking, setPicking] = useState(false);
  const [target, setTarget] = useState(goal ? String(goal.target / 100) : '');
  const [initial, setInitial] = useState('');
  const [source, setSource] = useState('wallet');
  const [monthly, setMonthly] = useState(goal?.monthly ? String(goal.monthly / 100) : '');
  const [start, setStart] = useState(goal?.start ?? today());
  const [due, setDue] = useState(goal?.due ?? '');
  const [priority, setPriority] = useState<Terms['priority']>(goal?.priority ?? 'Normal');
  const [notes, setNotes] = useState(goal?.notes ?? '');
  const [reminders, setReminders] = useState(goal?.reminders ?? false);
  const [links, setLinks] = useState<Record<string, string>>(() => Object.fromEntries(
    (goal?.allocations ?? []).filter(a => a.bps).map(a => [a.source, String(a.bps / 100)])));
  const pool = sources(ledger);
  const names = [...new Set([...categories, ...(ledger.dreams ?? []).map(g => g.category)])];
  function submit() {
    void save.commit(() => {
      const terms = { name, description, category, icon, cover, start: normalizeDigits(start.trim()), due: normalizeDigits(due.trim()),
        priority, notes, reminders, target: amount(target), monthly: amount(monthly) };
      const shares = pool.filter(item => links[item.id] !== undefined)
        .map(item => ({ source: item.id, bps: amount(links[item.id]) }));
      const opening = amount(initial);
      return saveDream(ledger, terms, shares, opening ? { source, amount: opening } : null, goal?.id);
    }, reminders && !goal?.reminders);
  }
  return <View style={{ gap: 12 }}>
    <Input label="Dream name" value={name} change={setName} />
    <Input label="Description" value={description} change={setDescription} long />
    {cover && <Image style={s.cover} source={{ uri: cover }} />}
    <View style={s.chips}>{icons.map(key => (
      <Pressable key={key} accessibilityRole="button" accessibilityLabel={key}
        accessibilityState={{ selected: !cover && icon === key }} style={[s.chip, !cover && key === icon && s.picked]}
        onPress={() => { setIcon(key); setCover(undefined); }}>
        <Feather name={key} color={!cover && key === icon ? colors.onPrimary : colors.primary} size={19} />
      </Pressable>
    ))}</View>
    <Action secondary label={text('Choose cover photo')} disabled={picking} onPress={async () => {
      setPicking(true);
      save.setError('');
      try { const uri = await pickCover(); if (uri) setCover(uri); }
      catch { save.setError('Could not load photo. Try a smaller image.'); }
      finally { setPicking(false); }
    }} />
    <Text style={s.title}>{text('Category')}</Text>
    <Choices values={names} value={category} select={setCategory} />
    <Input label="Category or custom name" value={category} change={setCategory} />
    <Input label="Target amount" value={target} change={setTarget} numeric />
    {!goal && <Input label="Initial saved amount" value={initial} change={setInitial} numeric />}
    {!!parseAmount(initial) && <SourcePicker ledger={ledger} selected={source} select={setSource} />}
    <Input label="Start date" value={start} change={setStart} date />
    <Input label="Target date (optional)" value={due} change={setDue} date />
    <Input label="Planned monthly savings" value={monthly} change={setMonthly} numeric />
    <Text style={s.title}>{text('Priority')}</Text>
    <Choices values={priorities} value={priority} select={setPriority} />
    <Text style={s.title}>{text('Linked savings')}</Text>
    <Text style={s.caption}>{text('Link a percentage of a balance. No money is moved. Only invested principal counts.')}</Text>
    {pool.map(item => {
      const active = links[item.id] !== undefined;
      return <View key={item.id} style={s.separator}>
        <View style={s.row}>
          <View style={s.flex}>
            <Text style={s.bold}>{text(item.name)}</Text>
            <Text style={s.caption}>{money(item.amount)} · {text(item.locked ? 'Locked' : 'Liquid')}</Text>
          </View>
          <Switch accessibilityLabel={text(item.name)} value={active} trackColor={{ true: colors.primary }}
            onValueChange={enabled => {
              const next = { ...links };
              if (enabled) next[item.id] = '100';
              else delete next[item.id];
              setLinks(next);
            }} />
        </View>
        {active && <Input label="Allocation (%)" numeric value={links[item.id]}
          change={v => setLinks({ ...links, [item.id]: v })} />}
      </View>;
    })}
    <Input label="Notes" value={notes} change={setNotes} long />
    <View style={s.row}>
      <Text style={[s.bold, s.flex]}>{text('Goal reminders')}</Text>
      <Switch accessibilityLabel={text('Goal reminders')} disabled={Platform.OS === 'web' && !reminders}
        value={reminders} onValueChange={setReminders} trackColor={{ true: colors.primary }} />
    </View>
    <Text style={s.caption}>{text(Platform.OS === 'web' ? 'Enable reminders in the mobile app.' :
      'Monthly savings, missed payments, deadlines and milestones.')}</Text>
    <SaveAction save={save} submit={submit} disabled={picking} />
  </View>;
}

function SaveAction({ save, submit, disabled }: { save: FormProps['save']; submit: () => void; disabled?: boolean }) {
  const { translateLabel: text } = useLanguage();
  const s = useDreamStyles();
  return <>
    {!!save.error && <Text accessibilityRole="alert" style={s.error}>{text(save.error)}</Text>}
    <Action label={text(save.busy ? 'Saving…' : 'Save')} disabled={save.busy || disabled} onPress={submit} />
  </>;
}

function SourcePicker({ ledger, selected, select, releasing }: {
  ledger: Ledger; selected: string; select: (id: string) => void; releasing?: Dream;
}) {
  const s = useDreamStyles();
  const { translateLabel: text, formatAmount: money } = useLanguage();
  return <>
    <Text style={s.title}>{text('Source account')}</Text>
    <Text style={s.caption}>{text(releasing ? 'Withdrawable' : 'Available to allocate')}</Text>
    {sources(ledger).filter(source => !source.locked).map(source => {
      const value = releasing ? releasing.allocations.find(a => a.source === source.id)?.funded : available(ledger, source);
      if (releasing && !value) return null;
      const active = source.id === selected;
      return <Pressable key={source.id} accessibilityRole="button" accessibilityState={{ selected: active }}
        onPress={() => select(source.id)} style={[s.chip, s.between, active && s.soft]}>
        <Text style={s.bold}>{text(source.name)}</Text>
        <Text style={s.emphasis}>{money(value ?? 0)}</Text>
      </Pressable>;
    })}
  </>;
}

export function AllocationForm({ ledger, goal, withdraw, save }: FormProps & { goal: Dream; withdraw: boolean }) {
  const s = useDreamStyles();
  const { translateLabel: text } = useLanguage();
  const first = sources(ledger).find(item => !item.locked && (withdraw
    ? goal.allocations.some(a => a.source === item.id && a.funded) : available(ledger, item) > 0));
  const [source, setSource] = useState(first?.id ?? 'wallet');
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [ref, setRef] = useState('');
  const linked = goal.allocations.some(a => a.source === source && a.bps > 0);
  return <View style={{ gap: 12 }}>
    <Text style={s.caption}>{text('This changes only your allocation. Your account balance stays the same.')}</Text>
    <SourcePicker ledger={ledger} selected={source} select={setSource} releasing={withdraw ? goal : undefined} />
    {withdraw && linked && <Text style={s.caption}>{text('Releasing linked savings converts the remaining share to a fixed allocation.')}</Text>}
    <Input label="Amount" value={value} change={setValue} numeric />
    <Input label="Reference (optional)" value={ref} change={setRef} />
    <Input label="Notes" value={note} change={setNote} long />
    <SaveAction save={save} submit={() => void save.commit(() =>
      allocate(ledger, goal.id, source, (withdraw ? -1 : 1) * amount(value), note.trim(), ref.trim()))} />
  </View>;
}
