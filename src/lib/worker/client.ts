import type { WorkerRequest, WorkerResponse, WorkerResultMap } from './protocol';

/**
 * Promise based RPC to the graph worker. Requests are processed in order by
 * a single worker; `cancelAll` terminates it (aborting long computations) and
 * a fresh worker is spawned lazily on the next call.
 */
class GraphWorkerClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  private get w(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./graph.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
        const p = this.pending.get(e.data.id);
        if (!p) return;
        this.pending.delete(e.data.id);
        if (e.data.ok) p.resolve(e.data.result);
        else p.reject(new Error(e.data.error));
      };
      this.worker.onerror = (e) => {
        e.preventDefault();
        this.failAll(new Error(e.message || 'Worker crashed (out of memory?)'));
      };
    }
    return this.worker;
  }

  call<T extends WorkerRequest['type']>(
    msg: Extract<WorkerRequest, { type: T }>,
    transfer: Transferable[] = [],
  ): Promise<WorkerResultMap[T]> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.w.postMessage({ ...msg, id }, transfer);
    });
  }

  get busy(): boolean {
    return this.pending.size > 0;
  }

  private failAll(err: Error) {
    for (const p of this.pending.values()) p.reject(err);
    this.pending.clear();
    this.worker?.terminate();
    this.worker = null;
  }

  cancelAll() {
    this.failAll(new Error('Cancelled'));
  }
}

export const graphWorker = new GraphWorkerClient();
