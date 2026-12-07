import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';

const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

export const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const backupName = () => `prescription-reader-backup-${localDate()}.json`;

/** Saves text as a file: a download on web, the share sheet on phones. */
export async function saveTextFile(text, fileName, { mimeType = 'text/plain', uti = 'public.plain-text', dialogTitle = 'Save file' } = {}) {
  if (Platform.OS === 'web') {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return fileName;
  }
  const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(fileUri, text, { encoding: FileSystem.EncodingType.UTF8 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, { mimeType, UTI: uti, dialogTitle });
  }
  // The share sheet has made its own copy; don't leave data in the cache.
  FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => {});
  return fileName;
}

/** Saves the backup as a .json file. */
export async function saveBackupFile(backup) {
  return saveTextFile(JSON.stringify(backup, null, 2), backupName(), {
    mimeType: 'application/json',
    uti: 'public.json',
    dialogTitle: 'Save backup',
  });
}

/** Lets the user pick a text file; returns { text, name } or null if cancelled. */
export async function pickTextFile({ types = ['*/*'], maxBytes = MAX_BACKUP_BYTES, tooLarge = 'This file is too large.' } = {}) {
  const result = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  if (asset.size && asset.size > maxBytes) throw new Error(tooLarge);
  let text;
  if (Platform.OS === 'web') {
    text = asset.file ? await asset.file.text() : await (await fetch(asset.uri)).text();
  } else {
    text = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });
    FileSystem.deleteAsync(asset.uri, { idempotent: true }).catch(() => {});
  }
  return { text, name: asset.name || '' };
}

/** Lets the user pick a backup file and returns its parsed JSON, or null if cancelled. */
export async function pickBackupFile() {
  const picked = await pickTextFile({
    types: ['application/json', 'text/plain', '*/*'],
    tooLarge: 'This file is too large to be a backup.',
  });
  if (!picked) return null;
  try {
    return JSON.parse(picked.text);
  } catch {
    throw new Error('This file is not a Prescription Reader backup.');
  }
}
