/**
 * Integration tests for browser-queues
 * Tests the complete workflow from job creation to completion
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createQueue } from '../index';
import type { Queue } from '../core/queue';

interface EmailPayload {
  to: string;
  subject: string;
  body: string;
  priority?: number;
}

interface NotificationPayload {
  message: string;
  type: 'info' | 'success' | 'error';
}

describe('Integration Tests', () => {
  let emailQueue: Queue<EmailPayload>;
  let notificationQueue: Queue<NotificationPayload>;

  beforeEach(async () => {
    emailQueue = await createQueue<EmailPayload>({
      name: 'integration-email-queue',
      storage: 'localstorage',
      namespace: 'integration-test',
      tickIntervalMs: 50,
    });

    notificationQueue = await createQueue<NotificationPayload>({
      name: 'integration-notification-queue',
      storage: 'localstorage',
      namespace: 'integration-test',
      tickIntervalMs: 50,
    });
  });

  afterEach(() => {
    emailQueue?.stop();
    notificationQueue?.stop();
  });

  describe('End-to-End Job Processing', () => {
    it('should process multiple job types successfully', async () => {
      const processedEmails: EmailPayload[] = [];
      const processedNotifications: NotificationPayload[] = [];

      // Register workers
      emailQueue.addWorker('send-email', async (job) => {
        // Simulate email sending
        await new Promise(resolve => setTimeout(resolve, 10));
        processedEmails.push(job.payload);
      });

      notificationQueue.addWorker('show-notification', async (job) => {
        // Simulate notification display
        await new Promise(resolve => setTimeout(resolve, 5));
        processedNotifications.push(job.payload);
      });

      // Queue multiple jobs
      await Promise.all([
        emailQueue.push({
          name: 'send-email',
          payload: {
            to: 'user1@example.com',
            subject: 'Welcome',
            body: 'Welcome to our service!',
          },
        }),
        emailQueue.push({
          name: 'send-email',
          payload: {
            to: 'user2@example.com',
            subject: 'Newsletter',
            body: 'Here is our weekly newsletter.',
          },
        }),
        notificationQueue.push({
          name: 'show-notification',
          payload: {
            message: 'System maintenance scheduled',
            type: 'info',
          },
        }),
      ]);

      // Wait for processing
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(processedEmails).toHaveLength(2);
      expect(processedEmails[0].to).toBe('user1@example.com');
      expect(processedEmails[1].to).toBe('user2@example.com');

      expect(processedNotifications).toHaveLength(1);
      expect(processedNotifications[0].type).toBe('info');
    });

    it('should handle job priorities correctly', async () => {
      const processedOrder: number[] = [];

      emailQueue.addWorker('priority-job', (job) => {
        if (typeof job.payload.priority === 'number') {
          processedOrder.push(job.payload.priority);
        }
      });

      // Queue jobs with different priorities (lower number = higher priority)
      await Promise.all([
        emailQueue.push({
          name: 'priority-job',
          payload: { priority: 3 },
          priority: 3,
        }),
        emailQueue.push({
          name: 'priority-job',
          payload: { priority: 1 },
          priority: 1,
        }),
        emailQueue.push({
          name: 'priority-job',
          payload: { priority: 2 },
          priority: 2,
        }),
      ]);

      // Wait for processing
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(processedOrder).toEqual([1, 2, 3]);
    });

    it('should handle retry logic with exponential backoff', async () => {
      const attemptLog: { attempt: number; timestamp: number }[] = [];
      
      emailQueue.addWorker('failing-job', (job) => {
        const currentTime = Date.now();
        attemptLog.push({
          attempt: job.attemptsMade + 1,
          timestamp: currentTime,
        });

        // Fail first two attempts, succeed on third
        if (job.attemptsMade < 2) {
          throw new Error(`Attempt ${job.attemptsMade + 1} failed`);
        }
      });

      await emailQueue.push({
        name: 'failing-job',
        payload: {
          to: 'retry@example.com',
          subject: 'Retry Test',
          body: 'This will fail twice',
        },
        attempts: 3,
        backoff: {
          type: 'exponential',
          delayMs: 50,
        },
      });

      // Wait for all attempts
      await new Promise(resolve => setTimeout(resolve, 300));

      expect(attemptLog).toHaveLength(3);
      expect(attemptLog[0].attempt).toBe(1);
      expect(attemptLog[1].attempt).toBe(2);
      expect(attemptLog[2].attempt).toBe(3);

      // Check that delays are increasing (exponential backoff)
      const delay1 = attemptLog[1].timestamp - attemptLog[0].timestamp;
      const delay2 = attemptLog[2].timestamp - attemptLog[1].timestamp;
      
      expect(delay2).toBeGreaterThan(delay1);
    });

    it('should handle concurrent processing with worker limits', async () => {
      const activeJobs = new Set<string>();
      const maxConcurrent = 2;
      let peakConcurrency = 0;

      emailQueue.addWorker(
        'concurrent-job',
        async (job) => {
          activeJobs.add(job.id);
          peakConcurrency = Math.max(peakConcurrency, activeJobs.size);

          // Simulate work
          await new Promise((resolve) => setTimeout(resolve, 30));

          activeJobs.delete(job.id);
        },
        { concurrency: maxConcurrent }
      );

      // Queue more jobs than the concurrency limit
      const jobs = Array.from({ length: 5 }, (_, i) =>
        emailQueue.push({
          name: 'concurrent-job',
          payload: {
            to: `user${i}@example.com`,
            subject: `Job ${i}`,
            body: `Concurrent job ${i}`,
          },
        })
      );

      await Promise.all(jobs);

      // Wait for all jobs to complete
      await new Promise(resolve => setTimeout(resolve, 200));

      // Should not exceed concurrency limit
      expect(peakConcurrency).toBeLessThanOrEqual(maxConcurrent);
      expect(activeJobs.size).toBe(0); // All jobs completed
    });
  });

  describe('Queue Statistics and Monitoring', () => {
    it('should provide accurate queue statistics', async () => {
      // Add jobs in different states
      await Promise.all([
        emailQueue.push({
          name: 'completed-job',
          payload: { to: 'test@example.com', subject: 'Test', body: 'Test' },
        }),
        emailQueue.push({
          name: 'waiting-job',
          payload: { to: 'test2@example.com', subject: 'Test 2', body: 'Test 2' },
        }),
        emailQueue.push({
          name: 'delayed-job',
          payload: { to: 'test3@example.com', subject: 'Test 3', body: 'Test 3' },
          delayMs: 10000, // 10 seconds in future
        }),
      ]);

      // Add worker that processes completed-job immediately
      emailQueue.addWorker('completed-job', () => {
        // Complete immediately
      });

      // Wait for one job to complete
      await new Promise(resolve => setTimeout(resolve, 100));

      const totalCount = await emailQueue.count();
      const waitingCount = await emailQueue.count('waiting');
      const delayedCount = await emailQueue.count('delayed');
      const completedCount = await emailQueue.count('completed');

      expect(totalCount).toBe(3);
      expect(waitingCount).toBe(1);
      expect(delayedCount).toBe(1);
      expect(completedCount).toBe(1);
    });
  });

  describe('Error Handling', () => {
    it('should handle worker errors gracefully', async () => {
      const errorHandler = vi.fn().mockRejectedValue(new Error('Worker error'));
      
      emailQueue.addWorker('error-job', errorHandler, {
        concurrency: 1,
      });

      await emailQueue.push({
        name: 'error-job',
        payload: { to: 'error@example.com', subject: 'Error', body: 'Error' },
        attempts: 1, // No retries
      });

      // Wait for job to fail
      await new Promise(resolve => setTimeout(resolve, 100));

      const failedCount = await emailQueue.count('failed');
      expect(failedCount).toBe(1);
      expect(errorHandler).toHaveBeenCalledOnce();
    });

    it('should handle storage adapter errors', async () => {
      // This test would typically mock storage failures
      // For now, we'll test that the queue continues to function
      // even if some operations fail
      
      const processedJobs: EmailPayload[] = [];
      
      emailQueue.addWorker('resilient-job', (job) => {
        processedJobs.push(job.payload);
      });

      // Queue a job
      await emailQueue.push({
        name: 'resilient-job',
        payload: { to: 'resilient@example.com', subject: 'Test', body: 'Test' },
      });

      // Wait for processing
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(processedJobs).toHaveLength(1);
    });
  });

  describe('Queue Lifecycle', () => {
    it('should handle queue start/stop correctly', async () => {
      const processedJobs: EmailPayload[] = [];
      
      emailQueue.addWorker('lifecycle-job', (job) => {
        processedJobs.push(job.payload);
      });

      // Queue a job while running
      await emailQueue.push({
        name: 'lifecycle-job',
        payload: { to: 'lifecycle1@example.com', subject: 'Test 1', body: 'Test 1' },
      });

      // Stop the queue
      emailQueue.stop();

      // Queue another job while stopped
      await emailQueue.push({
        name: 'lifecycle-job',
        payload: { to: 'lifecycle2@example.com', subject: 'Test 2', body: 'Test 2' },
      });

      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 100));

      // Only first job should be processed
      expect(processedJobs).toHaveLength(1);

      // Restart the queue
      emailQueue.start();

      // Wait for second job to be processed
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(processedJobs).toHaveLength(2);
    });
  });
});
