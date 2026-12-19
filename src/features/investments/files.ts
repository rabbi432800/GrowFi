import { Platform } from 'react-native';
import type { Terms } from './model';
type Doc = Terms['documents'][number];
export async function pickDocument(): Promise<Doc | undefined> {
  const picker = await import('expo-document-picker');
  const result = await picker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], copyToCacheDirectory: true, base64: Platform.OS === 'web' });
  if (result.canceled) return;
  const asset = result.assets[0];
  if (Platform.OS === 'web') {
    if (!asset.base64?.startsWith('data:') || asset.base64.length > 500000) throw new Error('Choose a document under 350 KB on web.');
    URL.revokeObjectURL(asset.uri);
    return { name: asset.name, uri: asset.base64 };
  }
  const { Directory, File, Paths } = await import('expo-file-system');
  const directory = new Directory(Paths.document, 'growfi-investments');
  directory.create({ idempotent: true });
  const filename = Date.now() + '-' + asset.name.replace(/[^a-z0-9.-]/gi, '_');
  await new File(asset.uri).copy(new File(directory, filename));
  return { name: asset.name, uri: filename };
}
export async function openDocument(doc: Doc) {
  if (Platform.OS === 'web') {
    const link = document.createElement('a');
    link.href = doc.uri;
    link.download = doc.name;
    link.click();
    return;
  }
  const { File, Paths } = await import('expo-file-system');
  const { shareAsync } = await import('expo-sharing');
  await shareAsync(new File(Paths.document, 'growfi-investments', doc.uri).uri);
}
export async function clearDocuments() {
  if (Platform.OS === 'web') return;
  const { Directory, Paths } = await import('expo-file-system');
  const folder = new Directory(Paths.document, 'growfi-investments');
  if (folder.exists) folder.delete();
}
