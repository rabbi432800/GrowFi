import { Feather } from '@react-native-vector-icons/feather';
import { useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { pocketMoneyId, type BudgetPlan } from '../budget/budget';
import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import type { Account, EntryKind } from './ledger';
import { useAccounts } from './useAccounts';

export const entryDetails = {
  income: { title: 'Income', icon: 'arrow-down-left', placeholder: 'e.g. Salary' },
  expense: { title: 'Expense', icon: 'arrow-up-right', placeholder: 'e.g. Lunch' },
  savings: { title: 'Savings', icon: 'target', placeholder: 'e.g. Emergency fund' },
  protected: { title: 'Protected', icon: 'shield', placeholder: 'e.g. Skipped takeaway' },
} as const;

type EntryProps = {
  kind: EntryKind;
  onKind?: (kind: EntryKind) => void;
  amount: string;
  onAmount: (value: string) => void;
  account: Account;
  onAccount: (account: Account) => void;
  category: string | null;
  onCategory: (id: string | null) => void;
  categories?: BudgetPlan['categories'];
  note: string;
  onNote: (value: string) => void;
  saving: boolean;
};

export function EntryFields({ kind, onKind, amount, onAmount, account, onAccount,
  category, onCategory, categories, note, onNote, saving }: EntryProps) {
  const { mode, colors } = useAppTheme();
  const s = useStyles();
  const { t, translateLabel, amountPlaceholder, language } = useLanguage();
  const { accounts, accountIds } = useAccounts();
  const { width, fontScale } = useWindowDimensions();
  const [focus, setFocus] = useState<'amount' | 'note' | null>(null);
  const protectedEntry = kind === 'protected';
  const twoColumns = Math.min(width * 0.92, 460) / fontScale < (language === 'de' ? 430 : 320);
  const [formHeight, setFormHeight] = useState(0);
  const [open, setOpen] = useState<'account' | 'category' | null>(null);

  function toggle(field: 'account' | 'category') {
    Keyboard.dismiss();
    setOpen(current => current === field ? null : field);
  }

  return (
    <View style={s.form} onLayout={event => setFormHeight(event.nativeEvent.layout.height)}>
      {open && <Pressable accessible={false} style={s.dismiss} onPress={() => setOpen(null)} />}
      <View style={[s.amountBox, focus === 'amount' && s.focused]}>
        <Text style={s.label}>{t('Amount')}</Text>
        <View style={s.amountRow}>
          <Text style={s.currency} accessible={false}>৳</Text>
          <TextInput
            accessibilityLabel={t('Amount in taka')} keyboardAppearance={mode} keyboardType="decimal-pad"
            value={amount} onChangeText={onAmount} editable={!saving} maxLength={14}
            placeholder={amountPlaceholder} placeholderTextColor={s.hint.color}
            selectionColor={colors.primary} onFocus={() => { setOpen(null); setFocus('amount'); }} onBlur={() => setFocus(null)}
            style={[s.amount, amount.length > 9 && s.longAmount]}
          />
        </View>
      </View>
      {onKind && <View style={s.types}>
        {(['expense', 'income', 'savings', 'protected'] as const).map(id => {
          const active = id === kind;
          return (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={t(entryDetails[id].title)} accessibilityState={{ selected: active }}
              disabled={saving} onPress={() => { setOpen(null); onKind(id); }}
              style={[s.type, twoColumns && s.half, active && s.activeType]}>
              <Feather name={entryDetails[id].icon} size={18} color={active ? colors.onPrimary : colors.ink} accessible={false} />
              <Text style={[s.typeText, active && s.activeTypeText]}>{t(entryDetails[id].title)}</Text>
            </Pressable>
          );
        })}
      </View>}
      {!protectedEntry && (
        <EntryDropdown formHeight={formHeight} icon="credit-card" expanded={open === 'account'} onToggle={() => toggle('account')}
          label={t(kind === 'income' ? 'Into account' : 'From account')} selected={account}
          disabled={saving} onSelect={onAccount}
          options={accountIds.map(id => ({ id, name: translateLabel(accounts[id].short), fullName: translateLabel(accounts[id].name) }))} />
      )}
      {kind === 'expense' && categories && (
        <EntryDropdown formHeight={formHeight} icon="tag" expanded={open === 'category'} onToggle={() => toggle('category')}
          label={t('Expense Category')} selected={category} disabled={saving} onSelect={onCategory}
          options={[
            { id: null, name: t('Uncategorized') },
            { id: pocketMoneyId, name: t('Pocket Money') },
            ...categories,
          ]} />
      )}
      <View style={s.field}>
        <Text style={s.label}>{t(protectedEntry ? 'Purpose (optional)' : 'Note (optional)')}</Text>
        <View style={[s.note, focus === 'note' && s.focused]}>
          <Feather name="edit-3" size={16} color={s.hint.color} accessible={false} />
          <TextInput accessibilityLabel={t(protectedEntry ? 'Optional purpose' : 'Optional note')}
            keyboardAppearance={mode} value={note} onChangeText={onNote} maxLength={100} editable={!saving}
            placeholder={t(entryDetails[kind].placeholder)} placeholderTextColor={s.hint.color}
            onFocus={() => { setOpen(null); setFocus('note'); }} onBlur={() => setFocus(null)}
            selectionColor={colors.primary} style={s.noteInput} />
        </View>
      </View>
    </View>
  );
}

function EntryDropdown<T extends string | null>({ label, selected, options, onSelect, disabled, icon, expanded, onToggle, formHeight }: {
  formHeight: number;
  icon: 'credit-card' | 'tag';
  expanded: boolean;
  onToggle: () => void;
  label: string;
  selected: T;
  options: { id: T; name: string; fullName?: string }[];
  onSelect: (id: T) => void;
  disabled: boolean;
}) {
  const s = useStyles();
  const { colors } = useAppTheme();
  const current = options.find(option => option.id === selected);
  const [anchor, setAnchor] = useState({ y: 0, height: 0 });
  const below = anchor.y + anchor.height + 6;
  const placement = formHeight - below >= 146
    ? { top: below, maxHeight: Math.min(186, formHeight - below) }
    : { bottom: formHeight - anchor.y + 6, maxHeight: Math.min(186, anchor.y - 6) };

  return (
    <>
      <View style={[s.field, expanded && s.activeField]} onLayout={({ nativeEvent: { layout } }) => {
        setAnchor({ y: layout.y, height: layout.height });
      }}>
        <Text style={s.label}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={label}
          accessibilityValue={{ text: current?.fullName ?? current?.name }}
          accessibilityState={{ expanded, disabled }} disabled={disabled} onPress={onToggle}
          style={[s.row, s.dropdown, expanded && s.focused]}>
          <Feather name={icon} size={16} color={colors.primary} accessible={false} />
          <Text style={s.choice}>{current?.name}</Text>
          <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.ink} accessible={false} />
        </Pressable>
      </View>
      <View style={[s.options, placement, !expanded && s.collapsed]}>
        <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {options.map(({ id, name, fullName }) => (
            <Pressable key={id ?? 'uncategorized'} accessibilityRole="button"
              accessibilityLabel={label + ', ' + (fullName ?? name)} accessibilityState={{ selected: selected === id }}
              disabled={disabled} onPress={() => { onSelect(id); onToggle(); }}
              style={({ pressed }) => [s.row, (selected === id || pressed) && s.selected]}>
              <Text style={s.choice}>{fullName ?? name}</Text>
              {selected === id && <Feather name="check" size={16} color={colors.primary} accessible={false} />}
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </>
  );
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  form: { gap: 16 },
  amountBox: { borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.primary + '0D',
    borderBottomColor: colors.primary + '30', borderBottomWidth: StyleSheet.hairlineWidth },
  amountRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  currency: { color: colors.primary, fontWeight: '700', fontSize: 27 },
  amount: { color: colors.ink, fontSize: 32, fontWeight: '700', minHeight: 48, flex: 1, minWidth: 0, padding: 0 },
  longAmount: { fontSize: 23 },
  hint: { color: colors.placeholder },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  type: { flexGrow: 1, flexBasis: '22%', minHeight: 60, paddingVertical: 9, alignItems: 'center',
    justifyContent: 'center', gap: 6, borderRadius: 12, backgroundColor: colors.ink + '0D' },
  half: { flexBasis: '46%', flexDirection: 'row', minHeight: 46 },
  activeType: { backgroundColor: colors.primary },
  typeText: { fontSize: 12, fontWeight: '600', textAlign: 'center', color: colors.ink, flexShrink: 1 },
  activeTypeText: { color: colors.onPrimary },
  field: { gap: 7 },
  label: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  dropdown: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.ink + '28', overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 46, paddingHorizontal: 13, paddingVertical: 9 },
  dismiss: { ...StyleSheet.absoluteFill, zIndex: 1 },
  activeField: { zIndex: 2 },
  options: { position: 'absolute', left: 0, right: 0, zIndex: 3, backgroundColor: colors.surface,
    borderRadius: 12, borderWidth: 1, borderColor: colors.cardDivider, overflow: 'hidden',
    boxShadow: `0px 6px 18px ${colors.sheetShadow}` },
  collapsed: { display: 'none' },
  selected: { backgroundColor: colors.primary + '12' },
  choice: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.ink },
  note: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.ink + '28' },
  noteInput: { flex: 1, minWidth: 0, minHeight: 46, fontSize: 15, color: colors.ink, padding: 0 },
  focused: { borderBottomColor: colors.primary },
}));
