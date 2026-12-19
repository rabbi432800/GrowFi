import type { Language } from '../i18n/messages';
import { dreamReminders, type Dream } from '../dreams/model';
import { Platform } from 'react-native';
import type { Investment } from './model';
import { reminders } from './portfolio';

let pending = Promise.resolve();
let configured = false;
async function service() {
  if (Platform.OS === 'web') throw new Error('Use the mobile app for device reminders.');
  const api = await import('expo-notifications');
  if (!configured) {
    api.setNotificationHandler({ handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
    }) });
    if (Platform.OS === 'android') await api.setNotificationChannelAsync('investments', {
      name: 'Savings & Investments', importance: api.AndroidImportance.DEFAULT,
    });
    configured = true;
  }
  return api;
}
export async function permit() {
  const api = await service();
  const permissions = await api.requestPermissionsAsync();
  if (!permissions.granted) throw new Error('Allow notifications in device settings or turn reminders off.');
}
export function syncReminders(list: Investment[], dreams: Dream[] = [], language: Language = 'en') {
  if (Platform.OS === 'web') return Promise.resolve();
  pending = pending.catch(() => {}).then(async () => {
    const api = await service();
    const now = Date.now();
    const planned = [...reminders(list, now, language), ...dreamReminders(dreams, now, language)]
      .sort((a, b) => a.at - b.at).slice(0, 60);
    const existing = await api.getAllScheduledNotificationsAsync();
    const keep = new Set<string>();
    for (const item of existing) {
      if (!item.identifier.startsWith('growfi-invest:') && !item.identifier.startsWith('growfi-dream:')) continue;
      const desired = planned.find(r => r.id === item.identifier);
      if (desired && item.content.data?.at === desired.at && item.content.body === desired.body) keep.add(item.identifier);
      else await api.cancelScheduledNotificationAsync(item.identifier);
    }
    if (planned.length && !(await api.getPermissionsAsync()).granted) throw new Error('Notifications disabled.');
    for (const row of planned) if (!keep.has(row.id)) {
      await api.scheduleNotificationAsync({
        identifier: row.id, content: { title: 'GrowFi', body: row.body, data: { at: row.at } },
        trigger: { type: api.SchedulableTriggerInputTypes.DATE, date: new Date(row.at), channelId: 'investments' },
      });
    }
  });
  return pending;
}
