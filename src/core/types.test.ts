/**
 * Unit tests for core types and interfaces
 */

import { describe, it, expect } from 'vitest';
import type { Job, BackoffOptions, JobState } from './types';
import { computeBackoffDelay } from './utils';

describe('Core Types', () => {
  describe('JobState', () => {
    it('should have all valid job states', () => {
      const validStates: JobState[] = [
        'waiting',
        'delayed',
        'active',
        'completed',
        'failed',
      ];
      
      expect(validStates).toHaveLength(5);
      expect(validStates).toContain('waiting');
      expect(validStates).toContain('delayed');
      expect(validStates).toContain('active');
      expect(validStates).toContain('completed');
      expect(validStates).toContain('failed');
    });
  });

  describe('Job Interface', () => {
    it('should create a valid job object', () => {
      const job: Job<{ message: string }> = {
        id: 'test-job-1',
        name: 'test-job',
        payload: { message: 'Hello World' },
        priority: 1,
        delayUntil: Date.now() + 1000,
        attemptsMade: 0,
        attempts: 3,
        backoff: { type: 'exponential', delayMs: 1000 },
        createdAt: Date.now(),
        updatedAt: Date.now(),
        state: 'waiting',
        queueId: 'test-queue',
        visibilityTimeoutMs: 30000,
        metadata: { source: 'test' },
      };

      expect(job.id).toBe('test-job-1');
      expect(job.name).toBe('test-job');
      expect(job.payload.message).toBe('Hello World');
      expect(job.state).toBe('waiting');
      expect(job.metadata?.source).toBe('test');
    });

    it('should work with minimal job object', () => {
      const job: Job<string> = {
        id: 'minimal-job',
        name: 'minimal',
        payload: 'test payload',
        attemptsMade: 0,
        attempts: 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        state: 'waiting',
        queueId: 'test-queue',
      };

      expect(job.id).toBe('minimal-job');
      expect(job.payload).toBe('test payload');
      expect(job.attempts).toBe(1);
    });
  });

  describe('BackoffOptions', () => {
    it('should support fixed backoff', () => {
      const backoff: BackoffOptions = {
        type: 'fixed',
        delayMs: 1000,
      };

      expect(backoff.type).toBe('fixed');
      expect(backoff.delayMs).toBe(1000);
    });

    it('should support exponential backoff', () => {
      const backoff: BackoffOptions = {
        type: 'exponential',
        delayMs: 500,
      };

      expect(backoff.type).toBe('exponential');
      expect(backoff.delayMs).toBe(500);
    });

    it('should support custom backoff function', () => {
      const backoff: BackoffOptions = {
        type: 'custom',
        fn: (attempt: number) => attempt * 1000,
      };

      expect(backoff.type).toBe('custom');
      expect(typeof backoff.fn).toBe('function');
      expect(backoff.fn(3)).toBe(3000);
    });
  });
});

describe('Backoff Calculations', () => {
  it('should return 0 for undefined backoff', () => {
    expect(computeBackoffDelay(undefined, 1)).toBe(0);
  });

  it('should calculate fixed backoff correctly', () => {
    const backoff: BackoffOptions = { type: 'fixed', delayMs: 1000 };
    
    expect(computeBackoffDelay(backoff, 1)).toBe(1000);
    expect(computeBackoffDelay(backoff, 2)).toBe(1000);
    expect(computeBackoffDelay(backoff, 5)).toBe(1000);
  });

  it('should calculate exponential backoff correctly', () => {
    const backoff: BackoffOptions = { type: 'exponential', delayMs: 1000 };
    
    expect(computeBackoffDelay(backoff, 1)).toBe(1000); // 2^0 * 1000
    expect(computeBackoffDelay(backoff, 2)).toBe(2000); // 2^1 * 1000
    expect(computeBackoffDelay(backoff, 3)).toBe(4000); // 2^2 * 1000
    expect(computeBackoffDelay(backoff, 4)).toBe(8000); // 2^3 * 1000
  });

  it('should handle custom backoff function', () => {
    const backoff: BackoffOptions = {
      type: 'custom',
      fn: (attempt: number) => attempt * 500,
    };
    
    expect(computeBackoffDelay(backoff, 1)).toBe(500);
    expect(computeBackoffDelay(backoff, 2)).toBe(1000);
    expect(computeBackoffDelay(backoff, 3)).toBe(1500);
  });

  it('should handle negative custom backoff values', () => {
    const backoff: BackoffOptions = {
      type: 'custom',
      fn: () => -500,
    };
    
    expect(computeBackoffDelay(backoff, 1)).toBe(0);
  });
});
