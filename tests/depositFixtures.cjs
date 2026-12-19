// Synthetic historical imports, independent of the demo and any developer's records.
const plan = {
  bank: 'Test Bank', source: 'wallet', number: '', opened: '2023-05-03', first: '2023-05-03',
  due: 3, rate: 5, frequency: 'Monthly', duration: 12, unit: 'Months', maturity: '',
  payout: 'At maturity', basis: 365, timing: 'Beginning', tax: 0, duty: 0, charges: 0,
  autoRenew: false, reminder: null, nominee: '', notes: '',
};
module.exports = [
  { ...plan, kind: 'FDR', name: 'Test fixed', method: 'Simple', amount: 1000000, documents: [] },
  { ...plan, kind: 'DPS', name: 'Test monthly', method: 'Compound', amount: 100000, documents: [] },
];
