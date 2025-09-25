/**
 * Unit tests for React hooks
 */

import React from 'react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {render, screen, waitFor} from '@testing-library/react';
import {userEvent} from '@testing-library/user-event';
import type {Queue} from '../core/queue.js';
import {QueueProvider, useDelayedJob, usePushJob, useQueue, useQueueContext, useQueueStats, useWorker} from './hooks';

// Mock the queue creation to avoid actual IndexedDB/LocalStorage operations
vi.mock('../index.js', () => ({
  createQueue: vi.fn().mockResolvedValue({
    id: 'mock-queue-id',
    name: 'mock-queue',
    push: vi.fn().mockResolvedValue({
      id: 'mock-job-id',
      name: 'mock-job',
      state: 'waiting',
    }),
    addWorker: vi.fn().mockReturnValue({
      id: 'mock-worker-id',
      name: 'mock-worker',
    }),
    count: vi.fn().mockImplementation((state) => {
      const counts = {
        undefined: 10,
        waiting: 3,
        delayed: 1,
        active: 2,
        completed: 4,
        failed: 0,
      };
      return Promise.resolve(counts[state as keyof typeof counts] ?? 0);
    }),
    start: vi.fn(),
    stop: vi.fn(),
  }),
}));

interface TestPayload {
  message: string;
}

describe('React Hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('useQueue', () => {
    const TestComponent = ({ config }: { config: Parameters<typeof useQueue>[0] }) => {
      const { queue, loading, error } = useQueue<TestPayload>(config);

      return (
        <div>
          <div data-testid="loading">{loading ? 'loading' : 'loaded'}</div>
          <div data-testid="error">{error ? 'error' : 'no-error'}</div>
          <div data-testid="queue-id">{queue?.id || 'no-queue'}</div>
        </div>
      );
    };

    it('should initialize queue successfully', async () => {
      render(<TestComponent config={{ name: 'test-queue' }} />);

      expect(screen.getByTestId('loading')).toHaveTextContent('loading');

      await waitFor(() => {
        expect(screen.getByTestId('loading')).toHaveTextContent('loaded');
        expect(screen.getByTestId('error')).toHaveTextContent('no-error');
        expect(screen.getByTestId('queue-id')).toHaveTextContent('mock-queue-id');
      });
    });

    it('should handle queue creation errors', async () => {
      const mockCreateQueue = vi.mocked(
        (await import('../index.js')).createQueue
      );
      mockCreateQueue.mockRejectedValueOnce(new Error('Creation failed'));

      render(<TestComponent config={{ name: 'failing-queue' }} />);

      await waitFor(() => {
        expect(screen.getByTestId('loading')).toHaveTextContent('loaded');
        expect(screen.getByTestId('error')).toHaveTextContent('error');
        expect(screen.getByTestId('queue-id')).toHaveTextContent('no-queue');
      });
    });

    it('should handle SSR environment', () => {
      const originalWindow = global.window;
      // @ts-expect-error - Simulating SSR environment
      delete global.window;

      render(<TestComponent config={{ name: 'ssr-queue' }} />);

      expect(screen.getByTestId('loading')).toHaveTextContent('loaded');
      expect(screen.getByTestId('queue-id')).toHaveTextContent('no-queue');

      global.window = originalWindow;
    });
  });

  describe('QueueProvider and useQueueContext', () => {
    const ChildComponent = () => {
      const { queue } = useQueueContext<TestPayload>();
      return <div data-testid="child-queue-id">{queue?.id || 'no-queue'}</div>;
    };

    const TestProvider = () => (
      <QueueProvider<TestPayload> config={{ name: 'provider-queue' }}>
        <ChildComponent />
      </QueueProvider>
    );

    it('should provide queue context to children', async () => {
      render(<TestProvider />);

      await waitFor(() => {
        expect(screen.getByTestId('child-queue-id')).toHaveTextContent('mock-queue-id');
      });
    });
  });

  describe('useWorker', () => {
    const TestWorkerComponent = ({
      queue,
      workerName,
      handler
    }: {
      queue?: any;
      workerName: string;
      handler: (job: any) => Promise<void>;
    }) => {
      useWorker({ queue, name: workerName, handler });
      return <div data-testid="worker-registered">Worker registered</div>;
    };

    it('should register worker when queue is available', async () => {
      const mockQueue = {
        addWorker: vi.fn().mockReturnValue({ id: 'worker-id', name: 'test-worker' }),
      };
      const handler = vi.fn();

      render(
        <TestWorkerComponent
          queue={mockQueue}
          workerName="test-worker"
          handler={handler}
        />
      );

      await waitFor(() => {
        expect(mockQueue.addWorker).toHaveBeenCalledWith(
          'test-worker',
          handler,
          undefined
        );
      });
    });

    it('should register worker with options', async () => {
      const mockQueue = {
        addWorker: vi.fn().mockReturnValue({ id: 'worker-id', name: 'advanced-worker' }),
      };
      const handler = vi.fn();

      const TestComponentWithOptions = () => {
        useWorker({
          queue: mockQueue,
          name: 'advanced-worker',
          handler,
          options: { concurrency: 3, visibilityTimeoutMs: 45000 }
        });
        return <div>Worker with options</div>;
      };

      render(<TestComponentWithOptions />);

      await waitFor(() => {
        expect(mockQueue.addWorker).toHaveBeenCalledWith(
          'advanced-worker',
          handler,
          { concurrency: 3, visibilityTimeoutMs: 45000 }
        );
      });
    });
  });

  describe('usePushJob', () => {
    const TestPushComponent = ({ queue }: { queue?: Queue<TestPayload> | null }) => {
      const pushJob = usePushJob<TestPayload>(queue);

      const handlePush = () => {
        void pushJob({
          name: 'test-job',
          payload: { message: 'Test message' },
          attempts: 3,
        });
      };

      return (
        <button data-testid="push-button" onClick={handlePush}>
          Push Job
        </button>
      );
    };

    it('should push job when queue is available', async () => {
      const user = userEvent.setup();
      const mockPush = vi.fn().mockResolvedValue({ id: 'job-id' });
      const mockQueue = { push: mockPush } as unknown as Queue<TestPayload>;

      render(<TestPushComponent queue={mockQueue} />);

      await user.click(screen.getByTestId('push-button'));

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith({
          name: 'test-job',
          payload: { message: 'Test message' },
          attempts: 3,
        });
      });
    });

    it('should throw error when queue is not ready', async () => {
      const user = userEvent.setup();
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      render(<TestPushComponent queue={null} />);

      await user.click(screen.getByTestId('push-button'));

      // The error should be caught and logged
      await waitFor(() => {
        expect(consoleSpy).toHaveBeenCalled();
      });

      consoleSpy.mockRestore();
    });
  });

  describe('useQueueStats', () => {
    const TestStatsComponent = ({ queue, interval }: { queue?: Queue<TestPayload> | null; interval?: number }) => {
      const stats = useQueueStats(queue, interval);

      return (
        <div>
          <div data-testid="total">{stats?.total ?? 'loading'}</div>
          <div data-testid="waiting">{stats?.waiting ?? 'loading'}</div>
          <div data-testid="active">{stats?.active ?? 'loading'}</div>
        </div>
      );
    };

    it('should fetch and display queue statistics', async () => {
      const mockQueue = {
        count: vi.fn().mockImplementation((state) => {
          const counts = {
            undefined: 10,
            waiting: 3,
            delayed: 1,
            active: 2,
            completed: 4,
            failed: 0,
          };
          return Promise.resolve(counts[state as keyof typeof counts] ?? 0);
        }),
      } as unknown as Queue<TestPayload>;

      render(<TestStatsComponent queue={mockQueue} interval={100} />);

      await waitFor(() => {
        expect(screen.getByTestId('total')).toHaveTextContent('10');
        expect(screen.getByTestId('waiting')).toHaveTextContent('3');
        expect(screen.getByTestId('active')).toHaveTextContent('2');
      });
    });

    it('should handle null queue gracefully', () => {
      render(<TestStatsComponent queue={null} />);

      expect(screen.getByTestId('total')).toHaveTextContent('loading');
      expect(screen.getByTestId('waiting')).toHaveTextContent('loading');
      expect(screen.getByTestId('active')).toHaveTextContent('loading');
    });
  });

  describe('useDelayedJob', () => {
    const TestDelayedComponent = ({ queue }: { queue?: any }) => {
      useDelayedJob({
        queue,
        name: 'cleanup-job',
        payload: { message: 'Cleanup task' },
        delayMs: 1000,
        options: { attempts: 1 },
      });

      return <div data-testid="delayed-job-mounted">Delayed job scheduled</div>;
    };

    it('should schedule delayed job on mount', async () => {
      const mockPush = vi.fn().mockResolvedValue({ id: 'delayed-job-id' });
      const mockQueue = { push: mockPush };

      render(<TestDelayedComponent queue={mockQueue} />);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith({
          name: 'cleanup-job',
          payload: { message: 'Cleanup task' },
          delayMs: 1000,
          attempts: 1,
        });
      });
    });

    it('should handle push errors gracefully', () => {
      const mockPush = vi.fn().mockRejectedValue(new Error('Push failed'));
      const mockQueue = { push: mockPush };

      // Should not throw error even if push fails
      expect(() => {
        render(<TestDelayedComponent queue={mockQueue} />);
      }).not.toThrow();
    });
  });
});
