import { ApiError, authHeaders, session } from './api';

/** Browser preview: fetch with the token and open the file in a new tab (or download it). */
export async function openFile(path: string, mimeType = 'application/pdf'): Promise<void> {
  const res = await fetch(`${session.server}${path}`, { headers: await authHeaders() });
  if (!res.ok) throw new ApiError(res.status, res.status === 404 ? 'That file isn’t available.' : 'The file couldn’t be downloaded.');
  const blob = new Blob([await res.blob()], { type: res.headers.get('Content-Type') ?? mimeType });
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export type LocalFile = { uri: string; name: string; type: string };

/** In the browser the picked file is a blob: URL; turn it back into a Blob for FormData. */
export async function appendFile(form: FormData, field: string, f: LocalFile): Promise<void> {
  const blob = await (await fetch(f.uri)).blob();
  form.append(field, blob, f.name);
}
