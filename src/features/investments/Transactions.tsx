import { useState } from 'react';
import { Text } from 'react-native';
import { normalizeDigits } from '../dashboard/ledger';
import type { Ledger } from '../dashboard/ledger';
import { useLanguage } from '../i18n/LanguageProvider';
import { Action, Field, Panel, useSignatureStyles, ValueRow } from '../signature/SignatureDetails';
import { pay, reverse, settle } from './book';
import type { Settlement } from './book';
import { AccountChoice, amount, Choice, Commit, Money } from './controls';
import { check, estimate, principal, schedule, today } from './model';
import type { Investment } from './model';
import { PlanForm } from './PlanForm';

type Props = { ledger: Ledger; item: Investment };
const input = (amount: number) => amount ? String(amount / 100) : '';
export function PaymentForm({ ledger, item, index, correction }: Props & { index: number; correction?: string }) {
  const { formatLoanDate, formatAmount, t, translateLabel: tr } = useLanguage();
  const s = useSignatureStyles();
  const dps = item.kind === 'DPS';
  const old = item.events.find(e => e.id === correction);
  const before = old ? { ...item, events: item.events.filter(e => e !== old) } : item;
  const rows = schedule(before, today());
  const row = rows[index];
  const [account, setAccount] = useState(old?.account ?? item.source);
  const [date, setDate] = useState(old?.date ?? today());
  const [value, setValue] = useState(input(old ? old.principal + old.interest : row?.remaining ?? 0));
  const [fees, setFees] = useState(input(old?.fees ?? 0));
  const [tax, setTax] = useState(input(old?.tax ?? 0));
  const [ref, setRef] = useState(old?.ref ?? '');
  const [note, setNote] = useState(old?.note ?? '');
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState(old?.parts.length && old.parts.length > 1 ? 'Multiple' : 'Single');
  if (!row || row.closed || item.end || old?.reversed) return <Text style={s.warning}>{t('This payment is no longer available.')}</Text>;
  function build() {
    const base = old ? reverse(ledger, item.id, old.id, reason) : ledger;
    return pay(base, item.id, { index, date, account, ref, note, multiple: mode === 'Multiple',
      amount: amount(value), tax: amount(tax), fees: amount(fees) });
  }
  return <Panel title={tr(dps ? 'Pay installment' : 'Receive interest')}>
    <Text style={s.body}>{item.name} · #{index + 1} · {formatLoanDate(row.date)}</Text>
    {dps && <>
      <Money label={t('Outstanding')} value={row.remaining} />
      <Choice label={t('Apply payment')} value={mode} options={['Single', 'Multiple']} onChange={setMode} />
      {mode === 'Multiple' && <Text style={s.muted}>{t('Allocated in order from this installment. Maximum')} {formatAmount(rows.slice(index).reduce((v, r) => v + r.remaining, 0))}</Text>}
    </>}
    <Field label={tr(dps ? 'Payment (৳)' : 'Gross interest received (৳)')} numeric value={value} onChange={setValue} />
    <AccountChoice label={tr(dps ? 'Pay from' : 'Receive into')} value={account} onChange={setAccount} />
    <Field label={t('Payment date')} date value={date} onChange={v => setDate(normalizeDigits(v))} />
    <Field label={t('Transaction reference')} value={ref} onChange={setRef} />
    {!dps && <Field label={t('Tax withheld (৳)')} numeric value={tax} onChange={setTax} />}
    <Field label={tr(dps ? 'Late fee (৳)' : 'Fees (৳)')} numeric value={fees} onChange={setFees} />
    <Field label={t('Notes')} value={note} onChange={setNote} />
    {old && <Field label={t('Correction reason')} value={reason} onChange={setReason} />}
    <Commit ledger={ledger} label={tr(old ? 'Replace payment' : dps ? 'Pay installment' : 'Record interest')} build={build} />
    {dps && !row.paid && !old && <Commit label={t('Waive installment')} ledger={ledger}
      build={() => pay(ledger, item.id, { index, date, account, ref, note, amount: 0, fees: 0, tax: 0 }, true)} />}
  </Panel>;
}

export function CloseForm({ ledger, item, renew }: Props & { renew: boolean }) {
  const { t, translateLabel: tr } = useLanguage();
  const s = useSignatureStyles();
  const base = principal(item);
  const q = estimate(item, item);
  const [account, setAccount] = useState(item.source);
  const [date, setDate] = useState(today());
  const [net, setNet] = useState('');
  const [interest, setInterest] = useState('');
  const [tax, setTax] = useState('');
  const [fees, setFees] = useState('');
  const [note, setNote] = useState('');
  const [ref, setRef] = useState('');
  const [cycle, setCycle] = useState<Settlement>();
  const [error, setError] = useState('');
  const early = date < item.maturity;
  function values() {
    check(net.trim(), 'Enter the actual net settlement.');
    return { date, account, net: amount(net), interest: amount(interest), tax: amount(tax), fees: amount(fees), note, ref };
  }
  function preview() {
    try {
      const payment = values();
      check(!early, 'Renewal is available from maturity.');
      settle(ledger, item.id, payment);
      setCycle(payment);
      setError('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Check the settlement.'); }
  }
  if (cycle) return <>
    <Action secondary label={t('Edit settlement')} onPress={() => setCycle(undefined)} />
    <PlanForm ledger={ledger} original={item} kind="FDR" renewal={cycle} />
  </>;
  return <Panel title={tr(renew ? 'Renew FDR' : early ? 'Close early' : 'Receive maturity')}>
    <Text style={s.body}>{item.name} · {item.bank}</Text>
    <Money label={t('Principal returned')} value={base} />
    <Money label={t('Estimated unpaid interest')} value={q.pending} />
    <Text style={s.muted}>{t('Only include interest and deductions not previously recorded. Enter the actual figures from your bank.')}</Text>
    <AccountChoice label={tr(renew ? 'Surplus or top-up account' : 'Receive into')} value={account} onChange={setAccount} />
    <Field label={t('Settlement date')} date value={date} onChange={v => setDate(normalizeDigits(v))} />
    <Field label={t('Additional gross interest (৳)')} numeric value={interest} onChange={setInterest} />
    <Field label={t('Tax withheld (৳)')} numeric value={tax} onChange={setTax} />
    <Field label={t('Penalty, duty and other charges (৳)')} numeric value={fees} onChange={setFees} />
    <Field label={tr(renew ? 'Actual net settlement before renewal (৳)' : 'Actual net settlement (৳)')} numeric value={net} onChange={setNet} />
    <Field label={t('Reference')} value={ref} onChange={setRef} />
    <Field label={t('Notes')} value={note} onChange={setNote} />
    {!!error && <Text style={s.warning}>{tr(error)}</Text>}
    {renew ? <Action label={t('Set new terms')} onPress={preview} /> :
      <Commit ledger={ledger} label={tr(early ? 'Close early' : 'Receive maturity')} build={() => settle(ledger, item.id, values())} />}
  </Panel>;
}

export function ReverseForm({ ledger, item, eventId }: Props & { eventId: string }) {
  const { formatLoanDate, t, translateLabel: tr } = useLanguage();
  const [reason, setReason] = useState('');
  const e = item.events.find(e => e.id === eventId);
  if (!e) return null;
  return <Panel title={t('Reverse transaction')}>
    <ValueRow label={tr(e.action)} value={formatLoanDate(e.date)} />
    <Money label={t('Account change')} value={-e.cash} />
    <Field label={t('Reason')} value={reason} onChange={setReason} />
    <Commit label={t('Reverse transaction')} ledger={ledger} build={() => reverse(ledger, item.id, eventId, reason)} />
  </Panel>;
}
