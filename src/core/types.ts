/**
 * Type definitions for browser-queues
 * A lightweight, browser-first job queue with persistence
 */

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
    metadata?: Record<string, unknown>;
}

export interface PushOptions {
    id?: string;
    priority?: number;
    delayMs?: number;
    attempts?: number; // default 1
    backoff?: BackoffOptions;
    visibilityTimeoutMs?: number; // default 30000
    metadata?: Record<string, unknown>;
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
    storage?: "indexeddb" | "auto"; // default auto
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

export type WorkerHandler<T = unknown> = (job: Job<T>, api: JobAPI) => Promise<void> | void;

export interface JobAPI {
    heartbeat: () => Promise<void>;
    extendLock: (ms: number) => Promise<void>;
}
