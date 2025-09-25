/**
 * Utility functions for browser-queues
 */

import type { BackoffOptions } from './types.js';

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const now = () => Date.now();
export const rid = () =>
   `${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

export function computeBackoffDelay(opts: BackoffOptions | undefined, attempt: number): number {
    if (!opts) return 0;
    if (opts.type === "fixed") return opts.delayMs;
    if (opts.type === "exponential") return Math.pow(2, attempt - 1) * opts.delayMs;
    if (opts.type === "custom") return Math.max(0, opts.fn(attempt));
    return 0;
}

// Helper functions for IndexedDB
export function reqAsPromise<T = unknown>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(new Error(JSON.stringify(req.error)));
    });
}

export async function iterateIndex<T = unknown>(
    index: IDBIndex,
    range: IDBKeyRange | undefined,
    onRow: (row: T) => boolean | void
): Promise<void> {
    await new Promise<void>((resolve, reject) => {
        const cursorReq = index.openCursor(range);
        cursorReq.onerror = () => reject(new Error(JSON.stringify(cursorReq.error)));
        cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) {
                resolve();
                return;
            }
            const cont = onRow(cursor.value as T);
            if (cont === false) {
                resolve();
                return;
            }
            cursor.continue();
        };
    });
}
