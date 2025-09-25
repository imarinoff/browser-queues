/**
 * IndexedDB storage adapter implementation
 */

import type { Job, JobState } from '../core/types.js';
import { now, reqAsPromise, iterateIndex } from '../core/utils.js';
import type { StorageAdapter } from './adapter.js';

export class IndexedDBAdapter implements StorageAdapter {
    private db?: IDBDatabase;
    private queueId!: string;
    private dbName(ns: string) {
        return `${ns}__${this.queueId}`;
    }

    constructor(private namespace: string) { }

    async init(queueId: string): Promise<void> {
        this.queueId = queueId;
        const name = this.dbName(this.namespace);
        this.db = await new Promise<IDBDatabase>((resolve, reject) => {
            const req = indexedDB.open(name, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                const store = db.createObjectStore("jobs", { keyPath: "id" });
                store.createIndex("by_state", "state", { unique: false });
                store.createIndex("by_delay", "delayUntil", { unique: false });
                store.createIndex("by_priority", ["priority", "createdAt"], { unique: false });
            };
            req.onerror = () => reject(new Error(JSON.stringify(req.error)));
            req.onsuccess = () => resolve(req.result);
        });
    }

    private tx(mode: IDBTransactionMode) {
        if (!this.db) throw new Error("DB not initialized");
        return this.db.transaction(["jobs"], mode).objectStore("jobs");
    }

    async put(job: Job): Promise<void> {
        const store = this.tx("readwrite");
        await reqAsPromise(store.put(job));
    }

    async get(jobId: string): Promise<Job | undefined> {
        const store = this.tx("readonly");
        const req = store.get(jobId);
        const job = await reqAsPromise(req) as Job | undefined;
        return job ?? undefined;
    }

    async delete(jobId: string): Promise<void> {
        const store = this.tx("readwrite");
        await reqAsPromise(store.delete(jobId));
    }

    async listDue(limit: number): Promise<Job[]> {
        // Collect jobs in states waiting or delayed but due.
        const store = this.tx("readonly");
        const idx = store.index("by_priority");
        const out: Job[] = [];
        await iterateIndex<Job>(idx, undefined, (job) => {
            if (out.length >= limit) return false;
            const isDue = (job.state === "waiting") || (job.state === "delayed" && (job.delayUntil ?? 0) <= now());
            if (isDue) out.push(job);
            return true;
        });
        return out;
    }

    async update(jobId: string, patch: Partial<Job>): Promise<Job | undefined> {
        const store = this.tx("readwrite");
        const current: Job | undefined = await reqAsPromise(store.get(jobId)) as Job | undefined;
        if (!current) return undefined;
        const next = { ...current, ...patch, updatedAt: now() } as Job;
        await reqAsPromise(store.put(next));
        return next;
    }

    async count(state?: JobState): Promise<number> {
        const store = this.tx("readonly");
        if (!state) return await reqAsPromise(store.count());
        const idx = store.index("by_state");
        return await reqAsPromise(idx.count(IDBKeyRange.only(state)));
    }
}
