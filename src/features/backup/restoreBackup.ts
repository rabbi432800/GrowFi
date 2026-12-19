import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { storageKeys, writeAppStorage } from '../appStorage';
import { emptyLedger, restoreLedger, type Ledger } from '../dashboard/ledger';
import { attachmentNames, preferences } from './exportBackup';

type Settings = Record<typeof preferences[number], string | null>;
type Backup = { createdAt: string; ledger: Ledger; settings: Settings; files: Map<string, string> };

function check(value: unknown): asserts value {
  if (!value) throw new Error('Invalid GrowFi backup');
}

function base64(value: unknown) {
  return typeof value === 'string' && value.length > 0 && value.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(value);
}

function documents(ledger: Ledger) {
  return (ledger.investments ?? []).flatMap(plan =>
    [plan, ...plan.revisions.map(r => r.before)].flatMap(version => version.documents));
}

export function parseBackup(raw: string): Backup {
  const data = JSON.parse(raw);
  check(data?.format === 'GrowFi' && data.version === 1 && typeof data.createdAt === 'string' &&
    Number.isFinite(Date.parse(data.createdAt)) && Array.isArray(data.attachments));
  const settings: Settings = data.settings;
  check(settings && preferences.every(key => settings[key] === null || typeof settings[key] === 'string'));
  check([null, 'light', 'dark'].includes(settings.theme) && [null, 'bn', 'en', 'de'].includes(settings.language) &&
    [null, 'true', 'false'].includes(settings.showAccountBalances));
  check(Array.isArray(data.ledger?.loans) && Object.keys(emptyLedger.balances).every(k => k in data.ledger.balances));
  const ledger = restoreLedger(JSON.stringify(data.ledger));
  const images = [settings.profilePhoto, settings.dashboardCover,
    ...Object.values(ledger.banks ?? {}).map(bank => bank?.logo), ...(ledger.dreams ?? []).map(goal => goal.cover)];
  for (const image of images) {
    check(image == null || (/^data:image\/(jpeg|png);base64,/.test(image) && base64(image.slice(image.indexOf(',') + 1))));
  }
  const expected = new Set(attachmentNames(ledger));
  const files = new Map<string, string>();
  for (const { name, base64: content } of data.attachments) {
    check(expected.delete(name) && base64(content));
    files.set(name, content);
  }
  check(!expected.size);
  for (const doc of documents(ledger)) {
    check(typeof doc.name === 'string' && doc.name.trim());
    if (doc.uri.startsWith('data:')) {
      check(/^data:(application\/pdf|image\/(jpeg|png));base64,/.test(doc.uri) &&
        base64(doc.uri.slice(doc.uri.indexOf(',') + 1)));
    }
  }
  return { createdAt: data.createdAt, settings, ledger, files };
}

export async function pickBackup() {
  const picker = await import('expo-document-picker');
  const result = await picker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true, base64: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (Platform.OS === 'web') {
    try {
      check(asset.file);
      return parseBackup(await asset.file.text());
    } finally {
      URL.revokeObjectURL(asset.uri);
    }
  }
  const { File } = await import('expo-file-system');
  const copy = new File(asset.uri);
  try {
    return parseBackup(await copy.text());
  } finally {
    copy.delete();
  }
}

async function stageDocuments(backup: Backup, ledger: Ledger, staged: { delete(): void }[]) {
  const docs = documents(ledger);
  if (!docs.length) return;
  if (Platform.OS === 'web') {
    for (const doc of docs) {
      if (doc.uri.startsWith('data:')) continue;
      const mime = /\.pdf$/i.test(doc.name) ? 'application/pdf' : /\.png$/i.test(doc.name) ? 'image/png' : 'image/jpeg';
      doc.uri = 'data:' + mime + ';base64,' + backup.files.get(doc.uri);
    }
    return;
  }
  const { File, Directory, Paths } = await import('expo-file-system');
  const folder = new Directory(Paths.document, 'growfi-investments');
  folder.create({ idempotent: true });
  const names = new Map<string, string>();
  for (const doc of docs) {
    const original = doc.uri;
    let name = names.get(original);
    if (!name) {
      const content = backup.files.get(original) ?? original.slice(original.indexOf(',') + 1);
      const extension = doc.name.match(/\.(pdf|png|jpe?g)$/i)?.[0] ?? '';
      name = Date.now() + '-restored-' + names.size + extension;
      const file = new File(folder, name);
      file.create({ overwrite: false });
      staged.push(file);
      await file.write(content, { encoding: 'base64' });
      names.set(original, name);
    }
    doc.uri = name;
  }
}

async function replaceValues(values: Map<string, string | null>) {
  const writes: [string, string][] = [];
  const removals: string[] = [];
  for (const [key, value] of values) {
    if (value === null) removals.push(key);
    else writes.push([key, value]);
  }
  if (writes.length) await AsyncStorage.multiSet(writes);
  if (removals.length) await AsyncStorage.multiRemove(removals);
}

export class RollbackFailed extends Error {}

export function restoreBackup(backup: Backup) {
  return writeAppStorage(async () => {
    const previous = new Map(await AsyncStorage.multiGet(Object.values(storageKeys)));
    const staged: { delete(): void }[] = [];
    try {
      // Keep the preview reusable after a failed write. Existing documents are never overwritten.
      const ledger = restoreLedger(JSON.stringify(backup.ledger));
      await stageDocuments(backup, ledger, staged);
      const raw = JSON.stringify(ledger);
      const next = new Map<string, string | null>([
        [storageKeys.ledger, raw], [storageKeys.recovery, raw],
        [storageKeys.pendingProfileImage, null], [storageKeys.damaged, null],
      ]);
      for (const key of preferences) next.set(storageKeys[key], backup.settings[key]);
      try {
        await replaceValues(next);
      } catch (error) {
        try { await replaceValues(previous); } catch { throw new RollbackFailed(); }
        throw error;
      }
    } catch (error) {
      if (!(error instanceof RollbackFailed)) {
        for (const file of staged) {
          try { file.delete(); } catch { /* Keep the original error. */ }
        }
      }
      throw error;
    }
  });
}
