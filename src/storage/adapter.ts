/**
 * Storage adapter interface and factory
 */

import type { Job, JobState, QueueOptions } from '../core/types.js';

export interface StorageAdapter {
    init(queueId: string): Promise<void>;
    put(job: Job): Promise<void>;
    get(jobId: string): Promise<Job | undefined>;
    delete(jobId: string): Promise<void>;
    listDue(limit: number): Promise<Job[]>; // waiting & due delayed, sorted by (priority, createdAt)
    update(jobId: string, patch: Partial<Job>): Promise<Job | undefined>;
    count(state?: JobState): Promise<number>;
}

export async function chooseAdapter(opts: Required<QueueOptions>): Promise<StorageAdapter> {
    const { storage, namespace } = opts;
    const hasIDB = typeof indexedDB !== "undefined";

    if (!hasIDB) {
        throw new Error('browser-queues: IndexedDB is required but not available in this environment.');
    }

    if (storage !== "indexeddb" && storage !== "auto") {
        throw new Error(`browser-queues: Unsupported storage option "${String(storage)}".`);
    }

    const { IndexedDBAdapter } = await import('./indexeddb.js');
    return new IndexedDBAdapter(namespace);
}
