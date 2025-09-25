/**
 * Test setup file for browser-queues
 * Configures the testing environment and mocks browser APIs
 */

import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  get length() {
    return this.store.size;
  }

  clear = vi.fn(() => {
    this.store.clear();
    this.removeEnumerableKeys();
  });

  getItem = vi.fn((key: string) => this.store.get(key) ?? null);

  key = vi.fn((index: number) => Array.from(this.store.keys())[index] ?? null);

  removeItem = vi.fn((key: string) => {
    this.store.delete(key);
    this.deleteEnumerableKey(key);
  });

  setItem = vi.fn((key: string, value: string) => {
    const normalized = String(value);
    this.store.set(key, normalized);
    this.defineEnumerableKey(key);
  });

  private defineEnumerableKey(key: string) {
    Object.defineProperty(this, key, {
      configurable: true,
      enumerable: true,
      get: () => this.store.get(key),
    });
  }

  private deleteEnumerableKey(key: string) {
    if (Object.prototype.hasOwnProperty.call(this, key)) {
      delete (this as Record<string, unknown>)[key];
    }
  }

  private removeEnumerableKeys() {
    for (const key of Object.keys(this)) {
      this.deleteEnumerableKey(key);
    }
  }
}

let memoryStorage: MemoryStorage;

const createNotificationMock = () =>
  Object.assign(
    vi.fn(() => ({
      close: vi.fn(),
      onclick: null,
      onclose: null,
      onerror: null,
      onshow: null,
    })),
    {
      permission: "granted" as NotificationPermission,
      requestPermission: vi
        .fn<() => Promise<NotificationPermission>>()
        .mockResolvedValue("granted" as NotificationPermission),
    }
  );

let notificationMock: ReturnType<typeof createNotificationMock>;

// Mock browser APIs that aren't available in jsdom
class MockIDBDatabase {
  transaction() {
    return {
      objectStore: () => ({
        put: vi.fn().mockResolvedValue(undefined),
        get: vi.fn().mockResolvedValue(undefined),
        delete: vi.fn().mockResolvedValue(undefined),
        count: vi.fn().mockResolvedValue(0),
        index: () => ({
          count: vi.fn().mockResolvedValue(0),
          openCursor: vi.fn(() => ({
            onsuccess: null,
            onerror: null,
            result: null,
          })),
        }),
      }),
    };
  }
}

class MockIDBRequest {
  onsuccess: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  result: unknown = undefined;
  error: Error | null = null;
}

// Mock IndexedDB
const mockIndexedDB = {
  open: vi.fn(() => {
    const request = new MockIDBRequest();
    setTimeout(() => {
      request.result = new MockIDBDatabase();
      request.onsuccess?.(new Event('success'));
    }, 0);
    return request;
  }),
  deleteDatabase: vi.fn(),
};

// Setup global mocks
beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();

  memoryStorage = new MemoryStorage();
  notificationMock = createNotificationMock();

  Object.defineProperty(global, 'indexedDB', {
    value: mockIndexedDB,
    configurable: true,
    writable: true,
  });

  Object.defineProperty(global, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });

  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });

    Object.defineProperty(window, 'Notification', {
      value: notificationMock,
      configurable: true,
      writable: true,
    });
  }

  Object.defineProperty(global, 'Notification', {
    value: notificationMock,
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  if (typeof document !== 'undefined') {
    document.body.innerHTML = '';
  }
});

// Mock console methods to avoid noise in tests (but allow explicit console usage)
global.console = {
  ...console,
  // Keep error and warn for debugging
  log: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
};
