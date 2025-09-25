
> browser-queues@0.1.0 test
> vitest run


[1m[46m RUN [49m[22m [36mv3.2.4 [39m[90mC:/Users/ivoma/WebstormProjects/browser-queues[39m

 [32m✓[39m src/core/types.test.ts [2m([22m[2m11 tests[22m[2m)[22m[32m 12[2mms[22m[39m
 [31m❯[39m src/storage/localStorage.test.ts [2m([22m[2m18 tests[22m[2m | [22m[31m18 failed[39m[2m)[22m[32m 19[2mms[22m[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mInitialization[2m > [22mshould initialize with empty storage[39m[32m 7[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mInitialization[2m > [22mshould create storage key correctly[39m[32m 1[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mBasic CRUD Operations[2m > [22mshould put and get a job[39m[32m 1[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mBasic CRUD Operations[2m > [22mshould return undefined for non-existent job[39m[32m 1[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mBasic CRUD Operations[2m > [22mshould update existing job on put[39m[32m 1[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mBasic CRUD Operations[2m > [22mshould delete a job[39m[32m 0[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mQuery Operations[2m > [22mshould list due jobs in priority order[39m[32m 1[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mQuery Operations[2m > [22mshould respect limit in listDue[39m[32m 1[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mQuery Operations[2m > [22mshould count all jobs[39m[32m 1[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mQuery Operations[2m > [22mshould count jobs by state[39m[32m 1[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mUpdate Operations[2m > [22mshould update existing job[39m[32m 0[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mUpdate Operations[2m > [22mshould return undefined when updating non-existent job[39m[32m 0[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mUpdate Operations[2m > [22mshould merge partial updates correctly[39m[32m 0[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mEdge Cases[2m > [22mshould handle empty storage gracefully[39m[32m 0[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mEdge Cases[2m > [22mshould handle corrupted storage data[39m[32m 1[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mEdge Cases[2m > [22mshould handle large job payloads[39m[32m 0[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mPerformance[2m > [22mshould handle multiple concurrent operations[39m[32m 1[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
[31m   [31m×[31m LocalStorageAdapter[2m > [22mPerformance[2m > [22mshould efficiently filter jobs by state[39m[32m 0[2mms[22m[39m
[31m     → Cannot read properties of undefined (reading 'delete')[39m
 [31m❯[39m src/react/hooks.test.tsx [2m([22m[2m12 tests[22m[2m | [22m[31m10 failed[39m[2m)[22m[32m 69[2mms[22m[39m
   [32m✓[39m React Hooks[2m > [22museQueue[2m > [22mshould initialize queue successfully[32m 29[2mms[22m[39m
   [32m✓[39m React Hooks[2m > [22museQueue[2m > [22mshould handle queue creation errors[32m 16[2mms[22m[39m
[31m   [31m×[31m React Hooks[2m > [22museQueue[2m > [22mshould handle SSR environment[39m[32m 6[2mms[22m[39m
[31m     → window is not defined[39m
[31m     → Cannot read properties of undefined (reading 'navigator')[39m
[31m   [31m×[31m React Hooks[2m > [22mQueueProvider and useQueueContext[2m > [22mshould provide queue context to children[39m[32m 1[2mms[22m[39m
[31m     → window is not defined[39m
[31m     → Cannot read properties of undefined (reading 'navigator')[39m
[31m   [31m×[31m React Hooks[2m > [22museWorker[2m > [22mshould register worker when queue is available[39m[32m 1[2mms[22m[39m
[31m     → window is not defined[39m
[31m     → Cannot read properties of undefined (reading 'navigator')[39m
[31m   [31m×[31m React Hooks[2m > [22museWorker[2m > [22mshould register worker with options[39m[32m 1[2mms[22m[39m
[31m     → window is not defined[39m
[31m     → Cannot read properties of undefined (reading 'navigator')[39m
[31m   [31m×[31m React Hooks[2m > [22musePushJob[2m > [22mshould push job when queue is available[39m[32m 2[2mms[22m[39m
[31m     → window is not defined[39m
[31m     → Cannot read properties of undefined (reading 'navigator')[39m
[31m   [31m×[31m React Hooks[2m > [22musePushJob[2m > [22mshould throw error when queue is not ready[39m[32m 1[2mms[22m[39m
[31m     → window is not defined[39m
[31m     → Cannot read properties of undefined (reading 'navigator')[39m
[31m   [31m×[31m React Hooks[2m > [22museQueueStats[2m > [22mshould fetch and display queue statistics[39m[32m 1[2mms[22m[39m
[31m     → window is not defined[39m
[31m     → Cannot read properties of undefined (reading 'navigator')[39m
[31m   [31m×[31m React Hooks[2m > [22museQueueStats[2m > [22mshould handle null queue gracefully[39m[32m 1[2mms[22m[39m
[31m     → window is not defined[39m
[31m     → Cannot read properties of undefined (reading 'navigator')[39m
[31m   [31m×[31m React Hooks[2m > [22museDelayedJob[2m > [22mshould schedule delayed job on mount[39m[32m 1[2mms[22m[39m
[31m     → window is not defined[39m
[31m     → Cannot read properties of undefined (reading 'navigator')[39m
[31m   [31m×[31m React Hooks[2m > [22museDelayedJob[2m > [22mshould handle push errors gracefully[39m[32m 6[2mms[22m[39m
[31m     → expected [Function] to not throw an error but 'ReferenceError: window is not defined' was thrown[39m
[31m     → Cannot read properties of undefined (reading 'navigator')[39m
 [31m❯[39m src/core/queue.test.ts [2m([22m[2m13 tests[22m[2m | [22m[31m1 failed[39m[2m)[22m[33m 614[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mQueue Creation[2m > [22mshould create a queue with default options[32m 91[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mQueue Creation[2m > [22mshould create a queue with custom options[32m 1[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mJob Management[2m > [22mshould push a job to the queue[32m 2[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mJob Management[2m > [22mshould push a delayed job[32m 1[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mJob Management[2m > [22mshould push a job with custom options[32m 1[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mWorker Management[2m > [22mshould add a worker[32m 1[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mWorker Management[2m > [22mshould add a worker with options[32m 1[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mJob Processing[2m > [22mshould process a job successfully[32m 117[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mJob Processing[2m > [22mshould retry failed jobs[32m 214[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mJob Processing[2m > [22mshould mark job as failed after max attempts[32m 154[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mQueue Statistics[2m > [22mshould return correct job counts[32m 1[2mms[22m[39m
   [32m✓[39m Queue[2m > [22mQueue Lifecycle[2m > [22mshould start and stop the queue[32m 1[2mms[22m[39m
[31m   [31m×[31m Queue[2m > [22mConcurrency Control[2m > [22mshould respect worker concurrency limits[39m[32m 30[2mms[22m[39m
[31m     → expected "spy" to be called 2 times, but got 0 times[39m
 [31m❯[39m src/test/integration.test.ts [2m([22m[2m8 tests[22m[2m | [22m[31m4 failed[39m[2m)[22m[33m 1184[2mms[22m[39m
[31m   [31m×[31m Integration Tests[2m > [22mEnd-to-End Job Processing[2m > [22mshould process multiple job types successfully[39m[32m 114[2mms[22m[39m
[31m     → expected [ { to: 'user1@example.com', …(2) } ] to have a length of 2 but got 1[39m
[31m   [31m×[31m Integration Tests[2m > [22mEnd-to-End Job Processing[2m > [22mshould handle job priorities correctly[39m[32m 117[2mms[22m[39m
[31m     → expected [ 1, 2 ] to deeply equal [ 1, 2, 3 ][39m
   [33m[2m✓[22m[39m Integration Tests[2m > [22mEnd-to-End Job Processing[2m > [22mshould handle retry logic with exponential backoff [33m 306[2mms[22m[39m
[31m   [31m×[31m Integration Tests[2m > [22mEnd-to-End Job Processing[2m > [22mshould handle concurrent processing with worker limits[39m[32m 215[2mms[22m[39m
[31m     → expected 1 to be +0 // Object.is equality[39m
   [32m✓[39m Integration Tests[2m > [22mQueue Statistics and Monitoring[2m > [22mshould provide accurate queue statistics[32m 108[2mms[22m[39m
   [32m✓[39m Integration Tests[2m > [22mError Handling[2m > [22mshould handle worker errors gracefully[32m 107[2mms[22m[39m
   [32m✓[39m Integration Tests[2m > [22mError Handling[2m > [22mshould handle storage adapter errors[32m 107[2mms[22m[39m
[31m   [31m×[31m Integration Tests[2m > [22mQueue Lifecycle[2m > [22mshould handle queue start/stop correctly[39m[32m 108[2mms[22m[39m
[31m     → expected [] to have a length of 1 but got +0[39m

[2m Test Files [22m [1m[31m4 failed[39m[22m[2m | [22m[1m[32m1 passed[39m[22m[90m (5)[39m
[2m      Tests [22m [1m[31m33 failed[39m[22m[2m | [22m[1m[32m29 passed[39m[22m[90m (62)[39m
[2m     Errors [22m [1m[31m2 errors[39m[22m
[2m   Start at [22m 01:47:49
[2m   Duration [22m 3.04s[2m (transform 293ms, setup 1.88s, collect 489ms, tests 1.90s, environment 4.68s, prepare 781ms)[22m

