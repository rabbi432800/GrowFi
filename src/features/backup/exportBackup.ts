import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { storageKeys, writeAppStorage } from '../appStorage';
import { emptyLedger, restoreLedger, type Ledger } from '../dashboard/ledger';

export const preferences = ['profileName', 'profilePhoto', 'dashboardCover', 'theme', 'language', 'showAccountBalances'] as const;
const mime = 'application/json';

export class MissingDocument extends Error {}

export function attachmentNames(ledger: Ledger) {
  const names = new Set<string>();
  for (const plan of ledger.investments ?? []) {
    for (const version of [plan, ...plan.revisions.map(r => r.before)]) {
      for (const { uri } of version.documents) {
        // Web attachments already contain the file in the ledger.
        if (uri.startsWith('data:')) continue;
        if (!/^\d+-[a-zA-Z0-9._-]+$/.test(uri)) throw new MissingDocument();
        names.add(uri);
      }
    }
  }
  return [...names];
}

async function snapshot() {
  const raw = await AsyncStorage.getItem(storageKeys.ledger);
  if (raw === null && (await AsyncStorage.getItem(storageKeys.recovery) !== null ||
    await AsyncStorage.getItem(storageKeys.damaged) !== null)) throw new Error('Reload the ledger first.');
  const ledger = raw === null ? emptyLedger : restoreLedger(raw);
  const values = new Map(await AsyncStorage.multiGet(preferences.map(key => storageKeys[key])));
  const settings = Object.fromEntries(preferences.map(key => [key, values.get(storageKeys[key]) ?? null]));
  return { format: 'GrowFi', version: 1, createdAt: new Date().toISOString(), settings, ledger };
}

// The storage queue keeps resets and ledger changes out of the snapshot.
// Serialize one native document at a time instead of holding all PDFs in memory.
async function writeSnapshot(write: (chunk: string) => Promise<void>, read: (name: string) => Promise<string>) {
  const data = await snapshot();
  const names = attachmentNames(data.ledger);
  const header = JSON.stringify(data);
  await write(header.slice(0, -1) + ',"attachments":[');
  for (const [index, name] of names.entries()) {
    const base64 = await read(name);
    if (!base64) throw new MissingDocument();
    await write((index ? ',' : '') + JSON.stringify({ name, base64 }));
  }
  await write(']}');
}

// Call inside writeAppStorage so attached files and settings match the ledger.
export async function webSnapshot() {
  const chunks: string[] = [];
  await writeSnapshot(async part => { chunks.push(part); }, async () => { throw new MissingDocument(); });
  return chunks;
}

export async function nativeSnapshot(output: import('expo-file-system').File) {
  const { File, Paths } = await import('expo-file-system');
  let append = false;
  await writeSnapshot(async part => {
    await output.write(part, { append });
    append = true;
  }, async name => {
    const file = new File(Paths.document, 'growfi-investments', name);
    if (!file.exists) throw new MissingDocument();
    return file.base64();
  });
}

export async function exportBackup() {
  const filename = 'GrowFi-backup-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
  if (Platform.OS === 'web') {
    const chunks = await writeAppStorage(webSnapshot);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(chunks, { type: mime }));
    link.download = filename;
    try {
      link.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
    return 'download' as const;
  }

  const { Directory, File, Paths } = await import('expo-file-system');
  const folder = await Directory.pickDirectoryAsync().catch((error: unknown) => {
    if (error instanceof Error && /cancel/i.test(error.message)) return null;
    throw error;
  });
  if (!folder) return null;
  const output = new File(Paths.cache, filename);
  output.create();
  try {
    await writeAppStorage(() => nativeSnapshot(output));
    await output.copy(folder);
    return 'saved' as const;
  } finally {
    // Only the private staging file belongs to this operation.
    output.delete();
  }
}
