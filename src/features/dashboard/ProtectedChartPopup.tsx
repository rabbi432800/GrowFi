import { useMemo, useState, type ComponentRef, type RefObject } from 'react';
import { Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageProvider';
import { useAppTheme } from '../theme/AppThemeProvider';
import { dashboardType } from '../theme/typography';
import { BottomSheet } from '../ui/BottomSheet';
import { useLedger } from './LedgerProvider';
import { ProtectedChart } from './ProtectedChart';
import type { Period } from './reportData';

export function ProtectedChartPopup({ initial, target, onClose }: {
  initial: Period;
  target: RefObject<ComponentRef<typeof View> | null>;
  onClose: () => void;
}) {
  const { t, formatAmount } = useLanguage();
  const { colors } = useAppTheme();
  const { ledger } = useLedger();
  const [now] = useState(() => new Date());
  const entries = useMemo(() => ledger?.entries.filter(e => e.kind === 'protected') ?? [], [ledger?.entries]);

  return (
    <BottomSheet visible centered compact panelHeight={504} blurTarget={target} title={t('Protected Money Log')} onClose={onClose}>
      <ProtectedChart entries={entries} now={now} initial={initial}>
        {summary => (
          <View style={{ gap: 4 }}>
            <Text style={{ ...dashboardType.label, color: colors.muted }}>{t('Total protected')}</Text>
            <Text style={{ ...dashboardType.amount, color: colors.success }}>{formatAmount(summary.total)}</Text>
            {!summary.purposes.length && <Text style={{ color: colors.muted }}>{t('No matching entries.')}</Text>}
          </View>
        )}
      </ProtectedChart>
    </BottomSheet>
  );
}
