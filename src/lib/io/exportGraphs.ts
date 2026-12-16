import { createZip, downloadBlob, safeFileName } from './download';
import { toEdgeListText } from './edgeList';
import { toParameterFile } from './params';
import { describeParams, formatParam } from '../models';
import { workspace } from '../store/workspace.svelte';
import type { GraphMeta } from '../types';

/**
 * Downloads a zip with one edge list (`.txt`) per graph plus, for generated
 * graphs, a re-importable parameter file (`.params.json`).
 */
export async function exportGraphsAsZip(graphs: GraphMeta[], zipName: string): Promise<void> {
  if (graphs.length === 0) return;
  const files: { name: string; content: string }[] = [];
  for (const g of graphs) {
    const data = await workspace.getData(g.id);
    if (!data) {
      workspace.notify('error', `Data of "${g.label}" is not available any more – skipped.`);
      continue;
    }
    const base = safeFileName(g.label);
    const header = [
      `ICEBERG export – ${g.label}`,
      `model: ${g.model}`,
      ...Object.entries(g.params).map(([k, v]) => `${k}: ${formatParam(v)}`),
    ];
    files.push({ name: `${base}.txt`, content: toEdgeListText(g.n, data.edges, header) });
    if (g.model !== 'IMPORT') {
      files.push({ name: `${base}.params.json`, content: JSON.stringify(toParameterFile(g.model, g.params), null, 2) });
    }
  }
  if (files.length === 0) return;
  downloadBlob(await createZip(files), `${safeFileName(zipName, 'graphs')}.zip`);
}

export function graphTitle(g: GraphMeta): string {
  return `${g.label} — ${describeParams(g.model, g.params)}`;
}
