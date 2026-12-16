import { BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js';

/** Triggers a browser download for a Blob. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke later: some browsers start the download asynchronously.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadText(text: string, fileName: string, type = 'text/plain'): void {
  downloadBlob(new Blob([text], { type }), fileName);
}

/** Packs several text files into a zip archive. Duplicate names get a numeric suffix. */
export async function createZip(files: { name: string; content: string }[]): Promise<Blob> {
  const writer = new ZipWriter(new BlobWriter('application/zip'));
  const used = new Set<string>();
  for (const file of files) {
    let name = file.name;
    for (let i = 2; used.has(name); i++) name = file.name.replace(/(\.[^.]*)?$/, `_${i}$1`);
    used.add(name);
    await writer.add(name, new TextReader(file.content));
  }
  return writer.close();
}

/** Makes a string safe to use as a file name. */
export function safeFileName(name: string, fallback = 'graph'): string {
  const cleaned = name.trim().replace(/[\\/:*?"<>|#\s]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

/** Quotes a CSV cell if needed. */
export function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
