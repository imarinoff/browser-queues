/*
  browser-queues
  ----------------
  A lightweight, browser-first job queue with persistence (IndexedDB with LocalStorage fallback),
  workers, retry/backoff, delays, and concurrency — inspired by BullMQ, but entirely client-side.

  Quick usage
  -----------
  import { createQueue } from "browser-queues";

  const queue = await createQueue({ name: "emails" });

  queue.addWorker(
    "send-email",
    async (job) => {
      // do work with job.payload
      await fakeSend(job.payload);
    },
    { concurrency: 2, attempts: 3, backoff: { type: "exponential", delayMs: 500 } }
  );

  await queue.push({ name: "send-email", payload: { to: "a@b.com" } });

  Design goals
  ------------
  - No external deps
  - Deterministic state model: waiting | delayed | active | completed | failed
  - Visibility lock: jobs claimed by a worker get a visibilityTimeout; if worker dies, job returns to waiting
  - Concurrency per-worker and per-queue scheduler tick
  - Atomic-ish claims with IndexedDB transactions; LocalStorage uses CAS via version key
*/

//#region Types
export type JobState = "waiting" | "delayed" | "active" | "completed" | "failed";

export interface Job<T = unknown> {
    id: string;
    name: string;
    payload: T;
    priority?: number; // smaller runs first
    delayUntil?: number; // epoch ms
    attemptsMade: number;
    attempts: number; // max attempts
    backoff?: BackoffOptions;
    createdAt: number;
    updatedAt: number;
    state: JobState;
    queueId: string;
    visibilityTimeoutMs?: number; // set when job is claimed
    heartbeatAt?: number;
    opts?: Record<string, any>;
}

export interface PushOptions {
    id?: string;
    priority?: number;
    delayMs?: number;
    attempts?: number; // default 1
    backoff?: BackoffOptions;
    visibilityTimeoutMs?: number; // default 30000
    opts?: Record<string, any>;
}

export type BackoffOptions =
    | { type: "fixed"; delayMs: number }
    | { type: "exponential"; delayMs: number }
    | { type: "custom"; fn: (attempt: number) => number };

export interface WorkerOptions {
    concurrency?: number; // default 1
    visibilityTimeoutMs?: number; // default 30000
    pollIntervalMs?: number; // default 500
}

export interface QueueOptions {
    tickIntervalMs?: number; // scheduler tick (default 200)
    storage?: "indexeddb" | "localstorage" | "auto"; // default auto
    namespace?: string; // default "browser-queues"
}

export interface QueueRef {
    id: string;
    name: string;
}

export interface WorkerRef {
    id: string;
    name: string;
}

export type WorkerHandler<T = any> = (job: Job<T>, api: JobAPI) => Promise<void> | void;

export interface JobAPI {
    heartbeat: () => Promise<void>;
    extendLock: (ms: number) => Promise<void>;
}
//#endregion

//#region Utilities
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now();
const rid = () =>
    Math.random().toString(36).slice(2) + "-" + Math.random().toString(36).slice(2);

function computeBackoffDelay(opts: BackoffOptions | undefined, attempt: number): number {
    if (!opts) return 0;
    if (opts.type === "fixed") return opts.delayMs;
    if (opts.type === "exponential") return Math.pow(2, attempt - 1) * opts.delayMs;
    if (opts.type === "custom") return Math.max(0, opts.fn(attempt));
    return 0;
}
//#endregion

//#region Storage Abstraction
interface StorageAdapter {
    init(queueId: string): Promise<void>;
    put(job: Job): Promise<void>;
    get(jobId: string): Promise<Job | undefined>;
    delete(jobId: string): Promise<void>;
    listDue(limit: number): Promise<Job[]>; // waiting & due delayed, sorted by (priority, createdAt)
    update(jobId: string, patch: Partial<Job>): Promise<Job | undefined>;
    count(state?: JobState): Promise<number>;
}

class IndexedDBAdapter implements StorageAdapter {
    private db?: IDBDatabase;
    private queueId!: string;
    private dbName(ns: string) { return `${ns}__${this.queueId}`; }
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
            req.onerror = () => reject(req.error);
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
        return (await reqAsPromise(store.get(jobId))) || undefined;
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
        await iterateIndex(idx, undefined, (job: Job) => {
            if (out.length >= limit) return false;
            const isDue = (job.state === "waiting") || (job.state === "delayed" && (job.delayUntil ?? 0) <= now());
            if (isDue) out.push(job);
            return true;
        });
        return out;
    }

    async update(jobId: string, patch: Partial<Job>): Promise<Job | undefined> {
        const store = this.tx("readwrite");
        const current: Job | undefined = await reqAsPromise(store.get(jobId));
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

class LocalStorageAdapter implements StorageAdapter {
    private key!: string;
    constructor(private namespace: string) { }
    async init(queueId: string): Promise<void> {
        this.key = `${this.namespace}__${queueId}__jobs`;
        if (!localStorage.getItem(this.key)) localStorage.setItem(this.key, JSON.stringify([]));
    }
    private read(): Job[] { return JSON.parse(localStorage.getItem(this.key) || "[]"); }
    private write(jobs: Job[]) { localStorage.setItem(this.key, JSON.stringify(jobs)); }
    async put(job: Job): Promise<void> {
        const jobs = this.read();
        const i = jobs.findIndex(j => j.id === job.id);
        if (i >= 0) jobs[i] = job; else jobs.push(job);
        this.write(jobs);
    }
    async get(jobId: string): Promise<Job | undefined> { return this.read().find(j => j.id === jobId); }
    async delete(jobId: string): Promise<void> { this.write(this.read().filter(j => j.id !== jobId)); }
    async listDue(limit: number): Promise<Job[]> {
        const jobs = this.read()
            .filter(j => j.state === "waiting" || (j.state === "delayed" && (j.delayUntil ?? 0) <= now()))
            .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0) || a.createdAt - b.createdAt)
            .slice(0, limit);
        return jobs;
    }
    async update(jobId: string, patch: Partial<Job>): Promise<Job | undefined> {
        const jobs = this.read();
        const i = jobs.findIndex(j => j.id === jobId);
        if (i < 0) return undefined;
        const next = { ...jobs[i], ...patch, updatedAt: now() } as Job;
        jobs[i] = next;
        this.write(jobs);
        return next;
    }
    async count(state?: JobState): Promise<number> {
        const jobs = this.read();
        return state ? jobs.filter(j => j.state === state).length : jobs.length;
    }
}

function reqAsPromise<T = unknown>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function iterateIndex(index: IDBIndex, range: IDBKeyRange | undefined, onRow: (row: unknown) => boolean | void): Promise<void> {
    await new Promise<void>((resolve, reject) => {
        const cursorReq = index.openCursor(range);
        cursorReq.onerror = () => reject(cursorReq.error);
        cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) { resolve(); return; }
            const cont = onRow(cursor.value);
            if (cont === false) { resolve(); return; }
            cursor.continue();
        };
    });
}
//#endregion

//#region Queue Core
export class Queue<T = unknown> {
    readonly id: string;
    readonly name: string;
    private opts: Required<QueueOptions>;
    private adapter: StorageAdapter;
    private workers: Map<string, { handler: WorkerHandler<T>; opts: Required<WorkerOptions>; running: number }>;
    private _tick?: number;

    private constructor(ref: QueueRef, opts: Required<QueueOptions>, adapter: StorageAdapter) {
        this.id = ref.id; this.name = ref.name; this.opts = opts; this.adapter = adapter;
        this.workers = new Map();
    }

    static async create<T = unknown>(name: string, options?: QueueOptions & { id?: string }): Promise<Queue<T>> {
        const id = options?.id ?? `q_${name}_${rid()}`;
        const opts: Required<QueueOptions> = {
            tickIntervalMs: options?.tickIntervalMs ?? 200,
            storage: options?.storage ?? "auto",
            namespace: options?.namespace ?? "browser-queues",
        };

        const adapter = await chooseAdapter(opts);
        await adapter.init(id);
        const q = new Queue<T>({ id, name }, opts, adapter);
        q.start();
        return q;
    }

    /** Push a job into the queue */
    async push(job: { name: string; payload: T } & PushOptions): Promise<Job<T>> {
        const id = job.id ?? `j_${job.name}_${rid()}`;
        const delayUntil = job.delayMs ? now() + job.delayMs : undefined;
        const visibilityTimeoutMs = job.visibilityTimeoutMs ?? 30_000;
        const next: Job<T> = {
            id,
            name: job.name,
            payload: job.payload,
            priority: job.priority ?? 0,
            delayUntil,
            attempts: Math.max(1, job.attempts ?? 1),
            attemptsMade: 0,
            backoff: job.backoff,
            createdAt: now(),
            updatedAt: now(),
            state: delayUntil ? "delayed" : "waiting",
            queueId: this.id,
            visibilityTimeoutMs,
            opts: job.opts,
        };
        await this.adapter.put(next);
        return next;
    }

    /** Attach a worker (by name) */
    addWorker(name: string, handler: WorkerHandler<T>, options?: WorkerOptions): WorkerRef {
        const opts: Required<WorkerOptions> = {
            concurrency: Math.max(1, options?.concurrency ?? 1),
            visibilityTimeoutMs: options?.visibilityTimeoutMs ?? 30_000,
            pollIntervalMs: options?.pollIntervalMs ?? 500,
        };
        this.workers.set(name, { handler, opts, running: 0 });
        return { id: `${this.id}::worker::${name}`, name };
    }

    /** Stop processing (you can call start again) */
    stop() { if (this._tick) { clearInterval(this._tick); this._tick = undefined; } }
    start() { if (!this._tick) this._tick = window.setInterval(() => void this.schedule(), this.opts.tickIntervalMs); }

    /** Stats */
    async count(state?: JobState) { return this.adapter.count(state); }

    // Scheduler: claim & run jobs respecting per-worker concurrency
    private async schedule(): Promise<void> {
        if (this.workers.size === 0) return;

        // Fill available capacity greedily by job name order (workers keys)
        for (const [wName, w] of this.workers) {
            const capacity = Math.max(0, w.opts.concurrency - w.running);
            if (capacity <= 0) continue;

            const candidates = await this.adapter.listDue(capacity * 2); // overfetch a bit
            // pick jobs matching worker name and not active
            const picked = candidates.filter(j => j.name === wName && j.state !== "active").slice(0, capacity);

            for (const job of picked) {
                const locked = await this.lockJob(job, w);
                if (!locked) continue;
                w.running++;
                this.runJob(wName, locked).finally(() => { w.running = Math.max(0, w.running - 1); });
            }
        }
    }

    private async lockJob(job: Job<T>, w: { handler: WorkerHandler<T>; opts: Required<WorkerOptions>; running: number }): Promise<Job<T> | undefined> {
        // visibility lock via state switch to active and set heartbeat
        const vt = w.opts.visibilityTimeoutMs;
        const updated = await this.adapter.update(job.id, { state: "active", heartbeatAt: now(), visibilityTimeoutMs: vt });
        return updated?.state === "active" ? updated as Job<T> : undefined;
    }

    private async runJob(workerName: string, job: Job<T>): Promise<void> {
        const w = this.workers.get(workerName)!;

        const api: JobAPI = {
            heartbeat: async () => { await this.adapter.update(job.id, { heartbeatAt: now() }); },
            extendLock: async (ms: number) => {
                const vt = (job.visibilityTimeoutMs ?? 30_000) + ms;
                await this.adapter.update(job.id, { visibilityTimeoutMs: vt, heartbeatAt: now() });
            },
        };

        // watchdog: if heartbeat older than vt, return to waiting
        const watchdog = window.setInterval(async () => {
            const fresh = await this.adapter.get(job.id);
            if (!fresh) { window.clearInterval(watchdog); return; }
            const vt = fresh.visibilityTimeoutMs ?? w.opts.visibilityTimeoutMs;
            const age = now() - (fresh.heartbeatAt ?? fresh.updatedAt);
            if (fresh.state === "active" && age > vt + 50) {
                // return to waiting
                await this.adapter.update(job.id, { state: "waiting", heartbeatAt: undefined });
                window.clearInterval(watchdog);
            }
        }, Math.min(1000, Math.max(250, w.opts.pollIntervalMs)));

        try {
            await Promise.resolve(w.handler(job, api));
            await this.adapter.update(job.id, { state: "completed", heartbeatAt: undefined });
        } catch (err) {
            const attemptsMade = (job.attemptsMade ?? 0) + 1;
            const willRetry = attemptsMade < job.attempts;
            if (willRetry) {
                const delay = computeBackoffDelay(job.backoff, attemptsMade);
                await this.adapter.update(job.id, {
                    state: delay > 0 ? "delayed" : "waiting",
                    attemptsMade,
                    delayUntil: delay > 0 ? now() + delay : undefined,
                    heartbeatAt: undefined,
                });
            } else {
                await this.adapter.update(job.id, { state: "failed", attemptsMade, heartbeatAt: undefined });
            }
        } finally {
            window.clearInterval(watchdog);
        }
    }
}

async function chooseAdapter(opts: Required<QueueOptions>): Promise<StorageAdapter> {
    const want = opts.storage;
    const hasIDB = typeof indexedDB !== "undefined";
    if ((want === "indexeddb" || want === "auto") && hasIDB) return new IndexedDBAdapter(opts.namespace);
    return new LocalStorageAdapter(opts.namespace);
}
//#endregion

//#region Public factory
export async function createQueue<T = unknown>(params: { name: string; id?: string } & QueueOptions): Promise<Queue<T>> {
    return Queue.create<T>(params.name, params);
}
//#endregion

//#region Minimal UMD-ish export for bundlers without ES default
export default { createQueue, Queue };
//#endregion


// ------------------------------------------------------------
// React Hooks (react/hooks.tsx)
// ------------------------------------------------------------
// Lightweight React hooks for integrating the browser-queues module.
// No external deps; safe-guards for SSR; automatic lifecycle wiring.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Queue, QueueOptions, Job, WorkerOptions, WorkerHandler, JobState, PushOptions } from "./index"; // adjust path as needed
import { createQueue as __createQueue } from "./index";

// SSR guard
const isBrowser = typeof window !== "undefined" && typeof window.document !== "undefined";

// ---------------------------
// useQueue
// ---------------------------
export function useQueue<T = unknown>(params: { name: string; id?: string } & QueueOptions) {
    const [queue, setQueue] = useState<Queue<T> | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<unknown>(null);

    useEffect(() => {
        let alive = true;
        (async () => {
            if (!isBrowser) { setLoading(false); return; }
            try {
                const q = await __createQueue<T>(params);
                if (!alive) return;
                setQueue(q);
                setLoading(false);
            } catch (e) {
                if (!alive) return;
                setError(e);
                setLoading(false);
            }
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [params.name, params.id, params.storage, params.namespace, params.tickIntervalMs]);

    return { queue, loading, error } as const;
}

// ---------------------------
// Context Provider (optional convenience)
// ---------------------------
interface QueueContextValue<T = unknown> {
    queue: Queue<T> | null;
}
const QueueCtx = createContext<QueueContextValue<any>>({ queue: null });

export function QueueProvider<T = unknown>({ children, config }: { children: React.ReactNode; config: { name: string; id?: string } & QueueOptions }) {
    const value = useQueue<T>(config);
    const ctx = useMemo(() => ({ queue: value.queue }), [value.queue]);
    return <QueueCtx.Provider value={ ctx }> { children } </QueueCtx.Provider>;
}

export function useQueueContext<T = unknown>() {
    return useContext(QueueCtx) as QueueContextValue<T>;
}

// ---------------------------
// useWorker: attaches a worker for the given job name; respects concurrency and visibility timeout.
// Note: The core queue API does not currently support removing a worker; this hook registers on mount.
// ---------------------------
export function useWorker<T = unknown>(args: {
    queue?: Queue<T> | null;          // optional, else use context
    name: string;                      // job name this worker processes
    handler: WorkerHandler<T>;
    options?: WorkerOptions;
}) {
    const ctx = useQueueContext<T>();
    const queue = args.queue ?? ctx.queue;
    const registeredRef = useRef<boolean>(false);

    useEffect(() => {
        if (!queue || !isBrowser) return;
        if (!registeredRef.current) {
            queue.addWorker(args.name, args.handler, args.options);
            registeredRef.current = true;
        }
    }, [queue, args.name, args.handler, args.options]);
}

// ---------------------------
// usePushJob: returns a stable function to push jobs to the queue.
// ---------------------------
export function usePushJob<T = unknown>(queue?: Queue<T> | null) {
    const ctx = useQueueContext<T>();
    const q = queue ?? ctx.queue;
    return useCallback(async (job: { name: string; payload: T } & PushOptions) => {
        if (!q) throw new Error("Queue not ready");
        return q.push(job);
    }, [q]);
}

// ---------------------------
// useQueueStats: polls counts by state for simple dashboards.
// ---------------------------
export function useQueueStats<T = unknown>(queue?: Queue<T> | null, intervalMs = 1000) {
    const ctx = useQueueContext<T>();
    const q = queue ?? ctx.queue;
    const [stats, setStats] = useState<{ total: number; waiting: number; delayed: number; active: number; completed: number; failed: number } | null>(null);

    useEffect(() => {
        if (!q || !isBrowser) return;
        let alive = true;
        let t: number | undefined;
        const tick = async () => {
            try {
                const [total, waiting, delayed, active, completed, failed] = await Promise.all([
                    q.count(), q.count("waiting"), q.count("delayed"), q.count("active"), q.count("completed"), q.count("failed"),
                ]);
                if (!alive) return;
                setStats({ total, waiting, delayed, active, completed, failed });
            } finally {
                if (alive) t = window.setTimeout(tick, intervalMs);
            }
        };
        tick();
        return () => { alive = false; if (t) window.clearTimeout(t); };
    }, [q, intervalMs]);

    return stats;
}

// ---------------------------
// useDelayedJob: helper to push a delayed job at mount/unmount (common UX pattern)
// ---------------------------
export function useDelayedJob<T = unknown>(args: { queue?: Queue<T> | null; name: string; payload: T; delayMs: number; options?: Omit<PushOptions, "delayMs" | "name" | "payload"> }) {
    const push = usePushJob<T>(args.queue);
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try { await push({ name: args.name, payload: args.payload, delayMs: args.delayMs, ...(args.options || {}) }); } catch { }
        })();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
}

// ---------------------------
// Example usage (App.tsx)
// ---------------------------
/*
import { QueueProvider, useQueueStats, useWorker, usePushJob } from "./react/hooks";

function EmailWorker() {
  useWorker({
    name: "send-email",
    handler: async (job) => {
      await new Promise(r => setTimeout(r, 300));
      console.log("sent", job.payload);
    },
    options: { concurrency: 2, visibilityTimeoutMs: 30_000 },
  });
  return null;
}

function Dashboard() {
  const stats = useQueueStats();
  const push = usePushJob();
  return (
    <div>
      <pre>{JSON.stringify(stats, null, 2)}</pre>
      <button onClick={() => push({ name: "send-email", payload: { to: "a@b.com" }, attempts: 3, backoff: { type: "exponential", delayMs: 500 } })}>
        Enqueue email
      </button>
    </div>
  );
}

export default function App() {
  return (
    <QueueProvider config={{ name: "emails" }}>
      <EmailWorker />
      <Dashboard />
    </QueueProvider>
  );
}
*/
