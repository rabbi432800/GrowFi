export const spacing = {
  page: 16,
  section: 16,
  card: 14,
  group: 12,
  row: 10,
  compact: 8,
} as const;

export const pageFrame = {
  width: '100%',
  maxWidth: 560,
  alignSelf: 'center',
} as const;

export const pageContent = {
  ...pageFrame,
  paddingHorizontal: spacing.page,
  paddingTop: spacing.page,
} as const;

// Center the back arrow on the page gutter inside its 44-point target.
export const backInset = (44 - 24) / 2;

export const headerFrame = {
  ...pageFrame,
  paddingHorizontal: spacing.page,
  paddingVertical: 6,
} as const;

export const pageToolbar = {
  ...headerFrame,
  paddingLeft: spacing.page - backInset,
  flexDirection: 'row',
  alignItems: 'center',
  gap: 4,
  minHeight: 56,
} as const;

export const settingsRow = {
  flexDirection: 'row',
  alignItems: 'center',
  minHeight: 56,
  gap: spacing.row,
  paddingHorizontal: spacing.card,
  paddingVertical: spacing.compact,
} as const;
