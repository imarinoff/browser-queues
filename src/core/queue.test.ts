/**
 * Unit tests for Queue class
 */

import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {Queue} from './queue';
import type {WorkerHandler} from './types';

interface TestPayload {
  message: string;
  id?: number;
}

describe('Queue', () => {
  let queue: Queue<TestPayload>;

  beforeEach(async () => {
    queue = await Queue.create<TestPayload>('test-queue', {
      storage: 'localstorage',
      namespace: 'test',
      tickIntervalMs: 50,
    });
  });

  afterEach(() => {
    queue?.stop();
  });

  describe('Queue Creation', () => {
    it('should create a queue with default options', async () => {
      const testQueue = await Queue.create('default-test');

      expect(testQueue.name).toBe('default-test');
      expect(testQueue.id).toContain('q_default-test_');

      testQueue.stop();
    });

    it('should create a queue with custom options', async () => {
      const testQueue = await Queue.create('custom-test', {
        id: 'custom-id',
        storage: 'localstorage',
        namespace: 'custom-ns',
        tickIntervalMs: 100,
      });

      expect(testQueue.name).toBe('custom-test');
      expect(testQueue.id).toBe('custom-id');

      testQueue.stop();
    });
  });

  describe('Job Management', () => {
    it('should push a job to the queue', async () => {
      const job = await queue.push({
        name: 'test-job',
        payload: { message: 'Hello World' },
      });

      expect(job.id).toContain('j_test-job_');
      expect(job.name).toBe('test-job');
      expect(job.payload.message).toBe('Hello World');
      expect(job.state).toBe('waiting');
      expect(job.attempts).toBe(1);
      expect(job.attemptsMade).toBe(0);
    });

    it('should push a delayed job', async () => {
      const job = await queue.push({
        name: 'delayed-job',
        payload: { message: 'Delayed' },
        delayMs: 1000,
      });

      expect(job.state).toBe('delayed');
      expect(job.delayUntil).toBeGreaterThan(Date.now());
    });

    it('should push a job with custom options', async () => {
      const job = await queue.push({
        name: 'custom-job',
        payload: { message: 'Custom' },
        id: 'custom-job-id',
        priority: 5,
        attempts: 3,
        visibilityTimeoutMs: 60000,
        backoff: { type: 'exponential', delayMs: 2000 },
        metadata: { source: 'test-suite' },
      });

      expect(job.id).toBe('custom-job-id');
      expect(job.priority).toBe(5);
      expect(job.attempts).toBe(3);
      expect(job.visibilityTimeoutMs).toBe(60000);
      expect(job.backoff?.type).toBe('exponential');
      expect(job.metadata?.source).toBe('test-suite');
    });
  });

  describe('Worker Management', () => {
    it('should add a worker', () => {
      const handler: WorkerHandler<TestPayload> = vi.fn();
      const workerRef = queue.addWorker('test-worker', handler);

      expect(workerRef.name).toBe('test-worker');
      expect(workerRef.id).toContain('worker::test-worker');
    });

    it('should add a worker with options', () => {
      const handler: WorkerHandler<TestPayload> = vi.fn();
      const workerRef = queue.addWorker('advanced-worker', handler, {
        concurrency: 3,
        visibilityTimeoutMs: 45000,
        pollIntervalMs: 250,
      });

      expect(workerRef.name).toBe('advanced-worker');
    });
  });

  describe('Job Processing', () => {
    it('should process a job successfully', async () => {
      const handler = vi.fn().mockResolvedValue(undefined);
      queue.addWorker('success-job', handler);

      const job = await queue.push({
        name: 'success-job',
        payload: { message: 'Success test' },
      });

      // Wait for job to be processed
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(handler).toHaveBeenCalledWith(
        expect.objectContaining({
          id: job.id,
          name: 'success-job',
          payload: { message: 'Success test' },
        }),
        expect.objectContaining({
          heartbeat: expect.any(Function),
          extendLock: expect.any(Function),
        })
      );
    });

    it('should retry failed jobs', async () => {
      const handler = vi.fn()
        .mockRejectedValueOnce(new Error('First failure'))
        .mockRejectedValueOnce(new Error('Second failure'))
        .mockResolvedValueOnce(undefined);

      queue.addWorker('retry-job', handler);

      await queue.push({
        name: 'retry-job',
        payload: { message: 'Retry test' },
        attempts: 3,
        backoff: { type: 'fixed', delayMs: 10 },
      });

      // Wait for retries
      await new Promise(resolve => setTimeout(resolve, 200));

      expect(handler).toHaveBeenCalledTimes(3);
    });

    it('should mark job as failed after max attempts', async () => {
      const handler = vi.fn().mockRejectedValue(new Error('Always fails'));
      queue.addWorker('failing-job', handler);

      await queue.push({
        name: 'failing-job',
        payload: { message: 'Failure test' },
        attempts: 2,
        backoff: { type: 'fixed', delayMs: 10 },
      });

      // Wait for all attempts
      await new Promise(resolve => setTimeout(resolve, 150));

      expect(handler).toHaveBeenCalledTimes(2);

      const failedCount = await queue.count('failed');
      expect(failedCount).toBe(1);
    });
  });

  describe('Queue Statistics', () => {
    it('should return correct job counts', async () => {
      // Add some jobs
      await queue.push({ name: 'job1', payload: { message: 'Test 1' } });
      await queue.push({ name: 'job2', payload: { message: 'Test 2' } });
      await queue.push({
        name: 'delayed-job',
        payload: { message: 'Delayed' },
        delayMs: 5000
      });

      const totalCount = await queue.count();
      const waitingCount = await queue.count('waiting');
      const delayedCount = await queue.count('delayed');

      expect(totalCount).toBe(3);
      expect(waitingCount).toBe(2);
      expect(delayedCount).toBe(1);
    });
  });

  describe('Queue Lifecycle', () => {
    it('should start and stop the queue', () => {
      const testQueue = new (Queue as any)({ id: 'test', name: 'test' }, {
        tickIntervalMs: 100,
        storage: 'localstorage',
        namespace: 'test'
      }, {
        init: vi.fn(),
        put: vi.fn(),
        get: vi.fn(),
        delete: vi.fn(),
        listDue: vi.fn(),
        update: vi.fn(),
        count: vi.fn(),
      });

      expect(testQueue._tick).toBeUndefined();

      testQueue.start();
      expect(testQueue._tick).toBeDefined();

      testQueue.stop();
      expect(testQueue._tick).toBeUndefined();
    });
  });

  describe('Concurrency Control', () => {
    it('should respect worker concurrency limits', async () => {
      const handler = vi.fn().mockImplementation(async () => {
        await new Promise(resolve => setTimeout(resolve, 50));
      });

      queue.addWorker('concurrent-job', handler, { concurrency: 2 });

      // Add 5 jobs
      await Promise.all([
        queue.push({ name: 'concurrent-job', payload: { message: '1' } }),
        queue.push({ name: 'concurrent-job', payload: { message: '2' } }),
        queue.push({ name: 'concurrent-job', payload: { message: '3' } }),
        queue.push({ name: 'concurrent-job', payload: { message: '4' } }),
        queue.push({ name: 'concurrent-job', payload: { message: '5' } }),
      ]);

      // Wait a bit for processing to start
      await new Promise(resolve => setTimeout(resolve, 25));

      // Should not exceed concurrency limit initially
      expect(handler).toHaveBeenCalledTimes(2);

      // Wait for all jobs to complete
      await new Promise(resolve => setTimeout(resolve, 200));

      // All jobs should eventually be processed
      expect(handler).toHaveBeenCalledTimes(5);
    });
  });
});
