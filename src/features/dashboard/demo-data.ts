const day = 24 * 60 * 60 * 1000;
const latestDay = Date.UTC(2026, 11, 17);

type Transaction = {
  title: string;
  category: string;
  amount: number;
  daysAgo: number;
};

export const transactions: Transaction[] = [
  { title: 'Freelance payment', category: 'Income', amount: 12500, daysAgo: 0 },
  { title: 'Groceries', category: 'Shopping', amount: -2450, daysAgo: 0 },
  { title: 'Internet bill', category: 'Bills', amount: -1200, daysAgo: 1 },
  { title: 'Lunch', category: 'Food', amount: -650, daysAgo: 2 },
  { title: 'Project payment', category: 'Income', amount: 8000, daysAgo: 2 },
  { title: 'Rent', category: 'Housing', amount: -8500, daysAgo: 3 },
  { title: 'Transport', category: 'Travel', amount: -480, daysAgo: 4 },
  { title: 'Tutoring', category: 'Income', amount: 4800, daysAgo: 5 },
  { title: 'Groceries', category: 'Shopping', amount: -1950, daysAgo: 6 },
  { title: 'Project deposit', category: 'Income', amount: 12500, daysAgo: 8 },
  { title: 'Household supplies', category: 'Shopping', amount: -4700, daysAgo: 10 },
  { title: 'Tutoring', category: 'Income', amount: 5300, daysAgo: 15 },
  { title: 'Utilities', category: 'Bills', amount: -3200, daysAgo: 18 },
  { title: 'Salary', category: 'Income', amount: 21000, daysAgo: 22 },
  { title: 'Travel', category: 'Travel', amount: -8200, daysAgo: 24 },
];

const weekday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const number = new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 });

export function formatAmount(amount: number) {
  return `৳${number.format(amount)}`;
}

export function formatDate(daysAgo: number) {
  return shortDate.format(latestDay - daysAgo * day);
}

function summarize(entries: Transaction[]) {
  return entries.reduce(
    (totals, { amount }) => {
      if (amount > 0) totals.income += amount;
      else totals.expense -= amount;
      return totals;
    },
    { income: 0, expense: 0 },
  );
}

export const periods = [
  { label: '7 days', days: 7, bucketSize: 1 },
  { label: '4 weeks', days: 28, bucketSize: 7 },
].map(({ label, days, bucketSize }) => {
  const entries = transactions.filter(({ daysAgo }) => daysAgo < days);
  const buckets = Array.from({ length: days / bucketSize }, (_, index) => {
    const start = days - index * bucketSize - 1;
    const end = start - bucketSize + 1;
    return {
      label: bucketSize === 1 ? weekday.format(latestDay - start * day) : formatDate(start),
      ...summarize(entries.filter(({ daysAgo }) => daysAgo <= start && daysAgo >= end)),
    };
  });

  return { label, buckets, ...summarize(entries) };
});

const openingBalance = 35380;
const allTime = summarize(transactions);
export const balance = openingBalance + allTime.income - allTime.expense;
