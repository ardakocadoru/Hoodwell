import { AppError, type NewProblem, type Problem } from './types.ts';
import type { ErrorKey } from './i18n/tr';

export type ProblemChange =
  | { kind: 'create'; input: NewProblem; photoIds: string[] }
  | { kind: 'status'; problemId: string; status: 'open' | 'in_review'; note: string | null };

export type PendingProblemChange = {
  id: string;
  change: ProblemChange;
  error?: ErrorKey;
};

export type DeliveredProblemChange = { problem: Problem; photoFailed: boolean };

export type Submission =
  | { state: 'queued' }
  | { state: 'sent'; delivery: DeliveredProblemChange }
  | { state: 'rejected'; error: ErrorKey };

type OutboxDependencies = {
  read: (owner: string) => Promise<PendingProblemChange[]>;
  write: (owner: string, entries: PendingProblemChange[]) => Promise<void>;
  canSend: (owner: string) => boolean;
  send: (owner: string, entry: PendingProblemChange) => Promise<DeliveredProblemChange>;
  changed: (owner: string, entries: PendingProblemChange[]) => void;
  delivered: (owner: string, delivery: DeliveredProblemChange, foreground: boolean) => void;
  dispose: (owner: string, entry: PendingProblemChange) => void;
};

export function createProblemOutbox(deps: OutboxDependencies) {
  const deliveries = new Map<string, Promise<Submission>>();
  // A stalled request must never block a new offline save.
  let storage: Promise<unknown> = Promise.resolve();
  function serializeStorage<T>(task: () => Promise<T>): Promise<T> {
    const result = storage.then(task);
    storage = result.catch(() => undefined);
    return result;
  }

  function save(owner: string, update: (entries: PendingProblemChange[]) => PendingProblemChange[]) {
    return serializeStorage(async () => {
      const entries = update(await deps.read(owner));
      await deps.write(owner, entries);
      deps.changed(owner, entries);
    });
  }

  async function drain(owner: string, submittedId?: string): Promise<Submission> {
    const entries = await serializeStorage(() => deps.read(owner));
    deps.changed(owner, entries);
    let result: Submission = { state: 'queued' };
    for (const entry of entries) {
      if (!deps.canSend(owner)) break;
      if (entry.error) continue;
      const foreground = entry.id === submittedId;
      let delivery: DeliveredProblemChange;
      try {
        delivery = await deps.send(owner, entry);
      } catch (e) {
        if (!(e instanceof AppError) || !['validation', 'forbidden', 'not_found'].includes(e.code)) break;
        await save(owner, (current) => foreground
          ? current.filter((item) => item.id !== entry.id)
          : current.map((item) => item.id === entry.id ? { ...item, error: e.key } : item));
        if (foreground) {
          deps.dispose(owner, entry);
          result = { state: 'rejected', error: e.key };
        }
        continue;
      }

      await save(owner, (current) => current.filter((item) => item.id !== entry.id));
      deps.dispose(owner, entry);
      deps.delivered(owner, delivery, foreground);
      if (foreground) result = { state: 'sent', delivery };
    }
    return result;
  }

  function startDelivery(owner: string, submittedId?: string): Promise<Submission> {
    const running = deliveries.get(owner);
    if (running) return running;
    const delivery = drain(owner, submittedId).finally(() => deliveries.delete(owner));
    deliveries.set(owner, delivery);
    return delivery;
  }

  return {
    async submit(owner: string, entry: PendingProblemChange): Promise<Submission> {
      await save(owner, (entries) => [...entries, entry]);
      if (!deps.canSend(owner)) return { state: 'queued' };

      const running = deliveries.get(owner);
      if (running) {
        // The in-flight drain might already have loaded its entries.
        void running.catch(() => undefined).then(() => startDelivery(owner)).catch(() => undefined);
        return { state: 'queued' };
      }
      try {
        return await startDelivery(owner, entry.id);
      } catch {
        // The initial save succeeded. A later storage failure leaves the entry
        // available to retry with the same operation ID.
        return { state: 'queued' };
      }
    },
    async flush(owner: string): Promise<void> {
      await startDelivery(owner);
    },
    discardRejected(owner: string): Promise<void> {
      return serializeStorage(async () => {
        const entries = await deps.read(owner);
        const remaining = entries.filter((entry) => !entry.error);
        await deps.write(owner, remaining);
        deps.changed(owner, remaining);
        for (const entry of entries) if (entry.error) deps.dispose(owner, entry);
      });
    },
  };
}
