/**
 * React hooks for browser-queues
 * Lightweight React hooks for integrating the browser-queues module.
 * No external deps; safe-guards for SSR; automatic lifecycle wiring.
 */

import * as React from "react";
import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from "react";
import type {PushOptions, QueueOptions, WorkerHandler, WorkerOptions} from '../core/types.js';
import type {Queue} from '../core/queue.js';
import {createQueue as __createQueue} from '../index.js';

// SSR guard
const isBrowser = typeof window !== "undefined" && typeof window.document !== "undefined";

// ---------------------------
// useQueue
// ---------------------------
export function useQueue<T = unknown>(params: { name: string; id?: string } & QueueOptions) {
    const [queue, setQueue] = useState<Queue<T> | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<unknown>(null);
    const { name, id, storage, namespace, tickIntervalMs } = params;
    const queueConfig = useMemo<{ name: string; id?: string } & QueueOptions>(() => ({
        name,
        id,
        storage,
        namespace,
        tickIntervalMs,
    }), [name, id, storage, namespace, tickIntervalMs]);

    useEffect(() => {
        let alive = true;
        (async () => {
            if (!isBrowser) {
                setLoading(false);
                return;
            }
            const q = await __createQueue<T>(queueConfig);
            if (!alive) return;
            setQueue(q);
            setLoading(false);
        })().catch((e) => {
            if (!alive) return;
            setError(e);
            setLoading(false);
        })
        return () => {
            alive = false;
        };
    }, [queueConfig]);

    return { queue, loading, error } as const;
}

// ---------------------------
// Context Provider (optional convenience)
// ---------------------------
interface QueueContextValue<T = unknown> {
    queue: Queue<T> | null;
}

const QueueCtx = createContext<QueueContextValue<unknown>>({ queue: null });

export function QueueProvider<T = unknown>({
    children,
    config
}: {
    children: React.ReactNode;
    config: { name: string; id?: string } & QueueOptions
}) {
    const value = useQueue<T>(config);
    const ctx = useMemo<QueueContextValue<unknown>>(() => ({
        queue: value.queue as Queue<unknown> | null
    }), [value.queue]);
    return <QueueCtx.Provider value={ctx}>{children}</QueueCtx.Provider>;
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
    const { queue: providedQueue, name, handler, options } = args;
    const queue = providedQueue ?? ctx.queue;
    const registeredRef = useRef<boolean>(false);

    useEffect(() => {
        if (!queue || !isBrowser || registeredRef.current) return;
        queue.addWorker(name, handler, options);
        registeredRef.current = true;
    }, [handler, name, options, queue]);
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
    const [stats, setStats] = useState<{
        total: number;
        waiting: number;
        delayed: number;
        active: number;
        completed: number;
        failed: number
    } | null>(null);

    useEffect(() => {
        if (!q || !isBrowser) return;
        let alive = true;
        let t: number | undefined;

        const tick = async () => {
            try {
                const [total, waiting, delayed, active, completed, failed] = await Promise.all([
                    q.count(),
                    q.count("waiting"),
                    q.count("delayed"),
                    q.count("active"),
                    q.count("completed"),
                    q.count("failed"),
                ]);
                if (!alive) return;
                setStats({ total, waiting, delayed, active, completed, failed });
            } finally {
                if (alive) t = window.setTimeout(() =>{
                    tick().catch(() => void 0);
                }, intervalMs);
            }
        };

        tick().catch(() => void 0);
        return () => {
            alive = false;
            if (t) window.clearTimeout(t);
        };
    }, [q, intervalMs]);

    return stats;
}

// ---------------------------
// useDelayedJob: helper to push a delayed job at mount/unmount (common UX pattern)
// ---------------------------
export function useDelayedJob<T = unknown>(args: {
    queue?: Queue<T> | null;
    name: string;
    payload: T;
    delayMs: number;
    options?: Omit<PushOptions, "delayMs" | "name" | "payload">
}) {
    const { queue, name, payload, delayMs, options } = args;
    const push = usePushJob<T>(queue);
    useEffect(() => {
        (async () => {
            try {
                await push({
                    name,
                    payload,
                    delayMs,
                    ...(options ?? {})
                });
            } catch {
                // Silent fail - job scheduling is optional
            }
        })().catch(() => void 0);
    }, [delayMs, name, options, payload, push]);
}
