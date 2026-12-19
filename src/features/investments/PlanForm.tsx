import { useLanguage } from '../i18n/LanguageProvider';
import { useState } from 'react';
import { Text } from 'react-native';
import { normalizeDigits } from '../dashboard/ledger';
import type { Ledger } from '../dashboard/ledger';
import { Action, Field, Panel, useSignatureStyles, ValueRow } from '../signature/SignatureDetails';
import { editInvestment, openInvestment, settle } from './book';
import type { Settlement } from './book';
import { AccountChoice, amount, Choice, Commit, Money, numeric } from './controls';
import { pickDocument } from './files';
import { check, estimate, maturity, periods, principal, today } from './model';
import type { Investment, Kind, Period, Terms } from './model';

const frequencies = Object.keys(periods) as Period[];
const textAmount = (n?: number) => n === undefined ? '' : String(n / 100);
export function PlanForm({ ledger, kind, original, calculator = false, renewal }: {
  ledger: Ledger; kind: Kind; original?: Investment; calculator?: boolean; renewal?: Settlement;
}) {
  const { formatLoanDate, t, translateLabel: tr } = useLanguage();
  const s = useSignatureStyles();
  const dps = kind === 'DPS';
  const edit = !!original && !renewal;
  const date = renewal?.date ?? original?.opened ?? today();
  const [mode, setMode] = useState('New');
  const [roll, setRoll] = useState('Principal only');
  const [fields, setFields] = useState({
    name: original?.name ?? '', bank: original?.bank ?? '', number: original?.number ?? '',
    source: renewal?.account ?? original?.source ?? 'wallet', amount: textAmount(original?.amount),
    opened: date, first: original?.first ?? '', due: original ? String(original.due) : '',
    duration: original ? String(original.duration) : '', unit: original?.unit ?? 'Months',
    maturity: edit && original.maturity !== maturity(original) ? original.maturity : '',
    rate: original ? String(original.rate) : '', method: original?.method ?? (dps ? 'Compound' : 'Simple'),
    frequency: original?.frequency ?? 'Monthly', timing: original?.timing ?? 'End',
    payout: original?.payout ?? 'At maturity', basis: original?.basis ?? 365,
    tax: original?.tax ? String(original.tax) : '', duty: textAmount(original?.duty),
    charges: textAmount(original?.charges), override: edit ? textAmount(original.override) : '',
    paid: '', pastInterest: '', pastTax: '', autoRenew: original?.autoRenew ?? false, reminder: original?.reminder ?? null,
    nominee: original?.nominee ?? '', notes: original?.notes ?? '', documents: edit ? original.documents : [],
  });
  const [fileError, setFileError] = useState('');
  const [picking, setPicking] = useState(false);
  function update<K extends keyof typeof fields>(key: K, value: typeof fields[K]) {
    setFields(old => ({ ...old, [key]: value }));
  }
  function field(key: keyof typeof fields, label: string, input: 'text' | 'number' | 'date' = 'text') {
    return <Field label={tr(label)} value={String(fields[key])} onChange={v => update(key, input === 'date' ? normalizeDigits(v) : v)}
      numeric={input === 'number'} date={input === 'date'} />;
  }
  const first = fields.first || fields.opened;
  const rolled = renewal && original && roll !== 'Custom' ? roll === 'Principal only' ? principal(original) : renewal.net : undefined;
  function terms(): Terms {
    const { paid: _paid, pastInterest: _past, pastTax: _tax, ...base } = fields;
    const t: Terms = {
      ...base, kind, amount: rolled ?? amount(fields.amount), rate: numeric(fields.rate), duration: numeric(fields.duration),
      tax: numeric(fields.tax || '0'), charges: amount(fields.charges), duty: amount(fields.duty),
      override: fields.override.trim() ? amount(fields.override) : undefined, first,
      due: numeric(fields.due || first.slice(-2)), name: fields.name.trim(), bank: fields.bank.trim(),
    };
    if (!t.maturity) t.maturity = maturity(t);
    return t;
  }
  let quote;
  let warning = '';
  try {
    const t = terms();
    quote = { ...estimate(t, edit ? original : undefined), maturity: t.maturity, duty: t.duty, charges: t.charges };
  } catch (err) {
    if (fields.duration && fields.rate && fields.amount) warning = err instanceof Error ? err.message : 'Check the terms.';
  }
  function build() {
    const t = terms();
    check(!picking, 'Wait for your document.');
    if (original && renewal) return settle(ledger, original.id, renewal, t);
    if (original) return editInvestment(ledger, original.id, t);
    const existing = mode === 'Existing';
    const history = existing && !dps && fields.payout !== 'At maturity';
    return openInvestment(ledger, t, existing, existing && (dps || history) ? numeric(fields.paid || '0') : 0,
      history ? amount(fields.pastInterest) : 0, history ? amount(fields.pastTax) : 0);
  }
  async function attach() {
    setPicking(true);
    setFileError('');
    try {
      const file = await pickDocument();
      if (file) update('documents', [...fields.documents, file]);
    } catch (err) { setFileError(err instanceof Error ? err.message : 'Could not add document.'); }
    finally { setPicking(false); }
  }
  return <>
    <Panel title={tr(calculator ? t('{kind} calculator', { kind }) : renewal ? 'New FDR cycle' : edit ? t('Edit {kind}', { kind }) : t('Add {kind}', { kind }))}>
      {!calculator && <>
        {!original && <Choice label={t('Registration')} options={['New', 'Existing']} value={mode} onChange={setMode} />}
        {mode === 'Existing' && <Text style={s.muted}>{t('Opening principal is already funded. No second withdrawal will be made.')}</Text>}
        {field('name', t('{kind} name', { kind }))}
        {field('bank', 'Bank or institution')}
        {field('number', 'Account or certificate number (optional)')}
      </>}
      {renewal && <Choice label={t('Renew')} options={['Principal only', 'Principal + net interest', 'Custom']} value={roll} onChange={setRoll} />}
      {rolled !== undefined || edit ? <Money label={tr(dps ? 'Installment' : 'Principal')} value={rolled ?? original!.amount} />
        : field('amount', dps ? 'Monthly installment (৳)' : 'Principal (৳)', 'number')}
      {field('rate', 'Annual interest (%)', 'number')}
      {original ? <ValueRow label={t('Opening date')} value={formatLoanDate(date)} /> : field('opened', 'Opening date', 'date')}
      {dps && <>
        {field('first', 'First installment · defaults to opening', 'date')}
        {field('due', 'Monthly due day · defaults to first installment day', 'number')}
        {mode === 'Existing' && field('paid', 'Installments already paid', 'number')}
      </>}
      {field('duration', 'Tenure', 'number')}
      <Choice label={t('Unit')} options={dps ? ['Months', 'Years'] : ['Days', 'Months', 'Years']} value={fields.unit}
        onChange={v => update('unit', v)} />
      {field('maturity', 'Maturity override · blank for automatic', 'date')}
      {quote && <ValueRow label={t('Maturity date')} value={formatLoanDate(quote.maturity)} />}
      {!calculator && !renewal && (!edit || dps) && <AccountChoice label={tr(dps ? 'Default payment account' : 'Funding account')}
        value={fields.source} onChange={v => update('source', v)} />}
    </Panel>
    <Panel title={t('Interest & deductions')}>
      <Choice label={t('Method')} options={['Simple', 'Compound']} value={fields.method} onChange={v => update('method', v)} />
      {fields.method === 'Compound' && <Choice label={t('Compounding')} options={frequencies} value={fields.frequency} onChange={v => update('frequency', v)} />}
      {dps ? <Choice label={t('Monthly deposit timing')} options={['Beginning', 'End']} value={fields.timing} onChange={v => update('timing', v)} />
        : <Choice label={t('Interest payout')} options={['At maturity', ...frequencies]} value={fields.payout} onChange={v => update('payout', v)} />}
      {mode === 'Existing' && !dps && fields.payout !== 'At maturity' && <>
        {field('paid', 'Interest payouts already received', 'number')}
        {field('pastInterest', 'Total prior gross interest (৳)', 'number')}
        {field('pastTax', 'Total prior withheld tax (৳)', 'number')}
        <Text style={s.muted}>{t('These amounts are historical. They do not affect current account balances.')}</Text>
      </>}
      <Choice label={t('Day basis for days or custom dates')} options={['365', '360', '366']} value={String(fields.basis)}
        onChange={v => update('basis', Number(v) as Terms['basis'])} />
      {field('tax', 'Tax on interest (%)', 'number')}
      {!dps && field('duty', 'Excise duty (৳)', 'number')}
      {field('charges', 'Other charges (৳)', 'number')}
      {field('override', 'Bank-confirmed net maturity (৳, optional)', 'number')}
      <Text style={s.muted}>{t('Projection assumes scheduled deposits. For periodic payouts enter only the final amount payable at maturity as the override.')}</Text>
    </Panel>
    {quote ? <Panel title={t('Estimate')}>
      <Money label={t('Principal')} value={quote.base} />
      <Money label={t('Gross interest')} value={quote.interest} />
      <Money label={t('Gross value')} value={quote.gross} />
      <Money label={t('Tax')} value={quote.tax} />
      <Money label={t('Excise duty')} value={quote.duty} />
      <Money label={t('Charges')} value={quote.charges} />
      <Money label={t('Total deductions')} value={quote.deductions} />
      <Money label={t('Net profit')} value={quote.profit} />
      <Money label={t('Net maturity')} value={quote.net} />
    </Panel> : <Text style={s.muted}>{tr(warning || 'Enter the amount, annual rate and tenure to calculate.')}</Text>}
    {!calculator && <Panel title={t('Preferences')}>
      <Choice label={t('Auto-renewal preference · confirm renewal manually')} options={['Off', 'On']}
        value={fields.autoRenew ? 'On' : 'Off'} onChange={v => update('autoRenew', v === 'On')} />
      <Choice label={t('Reminders · days before, plus due date')} options={['Off', '0', '1', '3', '7', '15', '30']}
        value={fields.reminder === null ? 'Off' : String(fields.reminder)}
        display={v => v === '0' ? t('Due date') : tr(v)} onChange={v => update('reminder', v === 'Off' ? null : Number(v))} />
      {!dps && field('nominee', 'Nominee (optional)')}
      {field('notes', 'Notes')}
      {fields.documents.map((file, index) => <Text key={index} style={s.body}>{file.name}</Text>)}
      <Action label={t('Attach PDF or image')} secondary disabled={picking} onPress={() => void attach()} />
      {!!fileError && <Text style={s.warning}>{tr(fileError)}</Text>}
      <Commit ledger={ledger} label={tr(renewal ? 'Confirm renewal' : edit ? 'Save changes' : mode === 'Existing' ? t('Import {kind}', { kind }) : t('Create {kind}', { kind }))}
        build={build} notify={fields.reminder !== null} />
    </Panel>}
  </>;
}
