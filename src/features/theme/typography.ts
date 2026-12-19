export const typography = {
  screenTitle: { fontSize: 22, fontWeight: '600', lineHeight: 30 },
  toolbarTitle: { fontSize: 18, fontWeight: '600', lineHeight: 25 },
  sectionTitle: { fontSize: 16, fontWeight: '600', lineHeight: 23 },
  cardTitle: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  label: { fontSize: 15, lineHeight: 22, fontWeight: '500' },
  field: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  button: { fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
  reading: { fontSize: 15, lineHeight: 24, fontWeight: '400' },
  supporting: { fontSize: 14, lineHeight: 21, fontWeight: '400' },
  compact: { fontSize: 12, lineHeight: 18, fontWeight: '400' },
  caption: { fontSize: 13, lineHeight: 19, fontWeight: '400' },
  amount: { fontSize: 23, fontWeight: '600', fontVariant: ['tabular-nums'], letterSpacing: -0.3 },
  prominentAmount: { fontSize: 30, fontWeight: '600', fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  metric: { fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  rowAmount: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
} as const;

export const dashboardType = {
  heading: typography.sectionTitle,
  label: typography.supporting,
  percentage: { fontSize: 13, lineHeight: 19, fontWeight: '500', fontVariant: ['tabular-nums'] },
  amount: { ...typography.metric, fontSize: 17, fontWeight: '500' },
} as const;
