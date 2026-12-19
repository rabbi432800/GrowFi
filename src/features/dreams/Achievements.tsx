import { Feather } from '@react-native-vector-icons/feather';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { useLedger } from '../dashboard/LedgerProvider';
import { useLanguage } from '../i18n/LanguageProvider';
import { Action } from '../signature/SignatureDetails';
import { PulseIconMotion, useReducedMotion } from '../signature/SignatureMotion';
import { BottomSheet } from '../ui/BottomSheet';
import { useDreamStyles } from './Cards';
import { balance } from './model';

type Notice = { id: string; name: string; level: number };

export function DreamAchievements() {
  const { ledger } = useLedger();
  const previous = useRef<Map<string, number> | null>(null);
  const [queue, setQueue] = useState<Notice[]>([]);
  const pending = useRef<Notice[]>([]);
  const s = useDreamStyles();
  const reduced = useReducedMotion();
  const { translateLabel: text } = useLanguage();
  useEffect(() => {
    if (!ledger) return;
    const levels = new Map<string, number>();
    const notices: Notice[] = [];
    for (const goal of ledger.dreams ?? []) {
      const level = goal.milestones.at(-1)?.level ?? 0;
      levels.set(goal.id, level);
      if (previous.current && !goal.archived && level > (previous.current.get(goal.id) ?? 0)) {
        notices.push({ id: goal.id, name: goal.name, level });
      }
    }
    previous.current = levels;
    // Keep pending celebrations across writes while the saving sheet dismisses.
    pending.current.push(...notices);
    if (!pending.current.length && !queue.length) return;
    const valid = (item: Notice) => ledger.dreams?.some(g => g.id === item.id && !g.archived &&
      g.milestones.at(-1)?.level === item.level && balance(g) * 100 >= g.target * item.level);
    if (!pending.current.length && queue.every(valid)) return;
    const timer = setTimeout(() => {
      const incoming = pending.current.splice(0);
      setQueue(items => [...items, ...incoming].filter(valid));
    }, 400);
    return () => clearTimeout(timer);
  }, [ledger, queue]);
  const notice = queue[0];
  if (!notice) return null;
  const close = () => setQueue(items => items.slice(1));
  return <BottomSheet centered compact visible onClose={close} title={text(notice.level === 100 ? 'Dream Achieved' : 'Milestone reached')}>
    <View style={s.hero}>
      <View style={s.center}>
        <PulseIconMotion animate={reduced === false} score={notice.level}>
          <Feather name="award" color="#F5A3C7" size={58} />
        </PulseIconMotion>
        <Text style={s.big}>{notice.level}%</Text>
        <Text style={s.white}>{notice.name}</Text>
        <Text style={s.white}>{text(notice.level === 100 ? 'Congratulations! Your dream is fully funded.' : 'Keep saving. You are getting closer!')}</Text>
      </View>
      <Action label={text('Continue')} onPress={close} />
    </View>
  </BottomSheet>;
}
