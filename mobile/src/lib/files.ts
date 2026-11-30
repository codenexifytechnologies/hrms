import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ApiError, authHeaders, session } from './api';

/**
 * Downloads a protected file from the API (payslip PDF, receipt, signed letter, ticket…) with the user's token and opens
 * the system share / open-with sheet, so it can be viewed in a PDF reader, saved to Files or sent on.
 * Files go to the app's cache folder (cleared by the system when space is needed).
 */
export async function openFile(path: string, mimeType = 'application/pdf'): Promise<void> {
  const folder = new Directory(Paths.cache, 'downloads');
  if (!folder.exists) folder.create({ intermediates: true });
  let file: File;
  try {
    file = await File.downloadFileAsync(`${session.server}${path}`, folder, { headers: await authHeaders(), idempotent: true });
  } catch {
    throw new ApiError(0, 'The file couldn’t be downloaded. Check your connection and try again.');
  }
  if (!(await Sharing.isAvailableAsync())) throw new ApiError(0, `Saved to ${file.uri}`);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: file.name });
}

/** A picked image or document, ready for FormData (React Native's { uri, name, type } form). */
export type LocalFile = { uri: string; name: string; type: string };

export async function appendFile(form: FormData, field: string, f: LocalFile): Promise<void> {
  form.append(field, { uri: f.uri, name: f.name, type: f.type } as unknown as Blob);
}
