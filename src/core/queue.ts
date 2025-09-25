/**
 * Main Queue implementation
 */

import type {
    Job,
    JobAPI,
    JobState,
    PushOptions,
    QueueOptions,
    QueueRef,
    WorkerHandler,
    WorkerOptions,
    WorkerRef
} from './types.js';
import {computeBackoffDelay, now, rid} from './utils.js';
import {chooseAdapter, type StorageAdapter} from '../storage/adapter.js';

export class Queue<T = unknown> {
    readonly id: string;
    readonly name: string;
    private opts: Required<QueueOptions>;
    private adapter: StorageAdapter;
    private workers: Map<string, {
        handler: WorkerHandler<T>;
        opts: Required<WorkerOptions>;
        running: number
    }>;
    private _tick: number | undefined;

    private constructor(ref: QueueRef, opts: Required<QueueOptions>, adapter: StorageAdapter) {
        this.id = ref.id;
        this.name = ref.name;
        this.opts = opts;
        this.adapter = adapter;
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
            metadata: job.metadata,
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
    stop() {
        if (this._tick === undefined) {
            return;
        }
        window.clearInterval(this._tick);
        this._tick = undefined;
    }

    start() {
        if (this._tick !== undefined) {
            return;
        }
        this._tick = window.setInterval(() => {
            void this.schedule();
        }, this.opts.tickIntervalMs);
    }

    /** Stats */
    async count(state?: JobState) {
        return this.adapter.count(state);
    }

    // Scheduler: claim & run jobs respecting per-worker concurrency
    private async schedule(): Promise<void> {
        if (this.workers.size === 0) return;

        // Fill available capacity greedily by job name order (workers keys)
        for (const [wName, w] of this.workers) {
            const capacity = Math.max(0, w.opts.concurrency - w.running);
            if (capacity <= 0) continue;

            const candidates = await this.adapter.listDue(capacity * 2); // overfetch a bit
            // pick jobs matching worker name and not active
            const picked = (candidates as Job<T>[])
                .filter(candidate => candidate.name === wName && candidate.state !== "active")
                .slice(0, capacity);

            for (const job of picked) {
                const locked = await this.lockJob(job, w);
                if (!locked) continue;
                w.running++;
                void this.runJob(wName, locked).finally(() => {
                    w.running = Math.max(0, w.running - 1);
                });
            }
        }
    }

    private async lockJob(job: Job<T>, w: { handler: WorkerHandler<T>; opts: Required<WorkerOptions>; running: number }): Promise<Job<T> | undefined> {
        // visibility lock via state switch to active and set heartbeat
        const vt = w.opts.visibilityTimeoutMs;
        const updated = await this.adapter.update(job.id, {
            state: "active",
            heartbeatAt: now(),
            visibilityTimeoutMs: vt
        });
        return updated?.state === "active" ? updated as Job<T> : undefined;
    }

    private async runJob(workerName: string, job: Job<T>): Promise<void> {
        const w = this.workers.get(workerName);
        if (!w) {
            return;
        }

        const api: JobAPI = {
            heartbeat: async () => {
                await this.adapter.update(job.id, { heartbeatAt: now() });
            },
            extendLock: async (ms: number) => {
                const vt = (job.visibilityTimeoutMs ?? 30_000) + ms;
                await this.adapter.update(job.id, {
                    visibilityTimeoutMs: vt,
                    heartbeatAt: now()
                });
            },
        };

        // watchdog: if heartbeat older than vt, return to waiting
        const watchdog = window.setInterval(() => {
            void (async () => {
                const fresh = await this.adapter.get(job.id);
                if (!fresh) {
                    window.clearInterval(watchdog);
                    return;
                }
                const vt = fresh.visibilityTimeoutMs ?? w.opts.visibilityTimeoutMs;
                const age = now() - (fresh.heartbeatAt ?? fresh.updatedAt);
                if (fresh.state === "active" && age > vt + 50) {
                    // return to waiting
                    await this.adapter.update(job.id, {
                        state: "waiting",
                        heartbeatAt: undefined
                    });
                    window.clearInterval(watchdog);
                }
            })();
        }, Math.min(1000, Math.max(250, w.opts.pollIntervalMs)));

        try {
            await Promise.resolve(w.handler(job, api));
            await this.adapter.update(job.id, {
                state: "completed",
                heartbeatAt: undefined
            });
        } catch (_err: unknown) {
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
                await this.adapter.update(job.id, {
                    state: "failed",
                    attemptsMade,
                    heartbeatAt: undefined
                });
                throw _err;
            }
        } finally {
            window.clearInterval(watchdog);
        }
    }
}
