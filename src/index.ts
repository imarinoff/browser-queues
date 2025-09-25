/**
 * browser-queues
 * ----------------
 * A lightweight, browser-first job queue backed by IndexedDB persistence,
 * workers, retry/backoff, delays, and concurrency — inspired by BullMQ, but entirely client-side.
 *
 * Quick usage
 * -----------
 * import { createQueue } from "browser-queues";
 *
 * const queue = await createQueue({ name: "emails" });
 *
 * queue.addWorker(
 *   "send-email",
 *   async (job) => {
 *     // do work with job.payload
 *     await fakeSend(job.payload);
 *   },
 *   { concurrency: 2, attempts: 3, backoff: { type: "exponential", delayMs: 500 } }
 * );
 *
 * await queue.push({ name: "send-email", payload: { to: "a@b.com" } });
 *
 * Design goals
 * ------------
 * - No external deps
 * - Deterministic state model: waiting | delayed | active | completed | failed
 * - Visibility lock: jobs claimed by a worker get a visibilityTimeout; if worker dies, job returns to waiting
 * - Concurrency per-worker and per-queue scheduler tick
 * - Atomic claims with IndexedDB transactions
 */

// Export all types
export type * from './core/types.js';

// Export main Queue class
export { Queue } from './core/queue.js';

// Export utility functions (if needed externally)
export { computeBackoffDelay, now, rid, sleep } from './core/utils.js';

// Export storage adapters (if needed for custom implementations)
export type { StorageAdapter } from './storage/adapter.js';
export { chooseAdapter } from './storage/adapter.js';
export { IndexedDBAdapter } from './storage/indexeddb.js';

// Public factory function
export async function createQueue<T = unknown>(params: { name: string; id?: string } & import('./core/types.js').QueueOptions): Promise<import('./core/queue.js').Queue<T>> {
    const { Queue } = await import('./core/queue.js');
    return Queue.create<T>(params.name, params);
}

// Minimal UMD-ish export for bundlers without ES default
export default { 
    createQueue
};
