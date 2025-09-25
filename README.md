# browser-queues 🚀

A lightweight, browser-first job queue with persistence (IndexedDB with LocalStorage fallback), workers, retry/backoff, delays, and concurrency — inspired by BullMQ, but entirely client-side.

## ✨ Features

- **🌐 Browser-First**: Designed specifically for client-side applications
- **💾 Persistent Storage**: Uses IndexedDB with LocalStorage fallback for job persistence
- **⚙️ Worker Management**: Register multiple workers with configurable concurrency
- **🔄 Retry Logic**: Built-in exponential backoff and custom retry strategies
- **⏱️ Delayed Jobs**: Schedule jobs to run after a specific delay
- **🎯 Priority Queues**: Jobs are processed based on priority (lower number = higher priority)
- **🔒 Visibility Timeout**: Jobs are locked during processing with automatic recovery
- **⚛️ React Integration**: Complete React hooks for seamless integration
- **📦 Zero Dependencies**: No external runtime dependencies
- **💪 TypeScript**: Full TypeScript support with comprehensive type definitions

## 🏗️ Design Goals

- **Deterministic State Model**: `waiting` → `delayed` → `active` → `completed`/`failed`
- **Visibility Lock**: Jobs claimed by workers get a visibility timeout; if worker dies, job returns to waiting
- **Per-Worker Concurrency**: Each worker type can process multiple jobs simultaneously
- **Atomic Operations**: Uses IndexedDB transactions for reliable job state management
- **Browser Compatibility**: Works in all modern browsers with IndexedDB or LocalStorage

## 📦 Installation

```bash
npm install browser-queues
```

## 🚀 Quick Start

```typescript
import { createQueue } from "browser-queues";

// Create a queue
const queue = await createQueue({ name: "emails" });

// Add a worker
queue.addWorker(
  "send-email",
  async (job) => {
    // Process the job
    console.log("Sending email to:", job.payload.to);
    await sendEmail(job.payload);
  },
  { 
    concurrency: 2, 
    attempts: 3, 
    backoff: { type: "exponential", delayMs: 500 } 
  }
);

// Push a job
await queue.push({ 
  name: "send-email", 
  payload: { 
    to: "user@example.com", 
    subject: "Welcome!", 
    body: "Thanks for signing up!" 
  } 
});
```

## 📖 API Reference

### Creating a Queue

```typescript
import { createQueue } from "browser-queues";

const queue = await createQueue({
  name: "my-queue",           // Required: unique queue name
  id?: "custom-id",           // Optional: custom queue ID
  tickIntervalMs?: 200,       // Optional: scheduler tick interval (default: 200ms)
  storage?: "auto",           // Optional: "indexeddb", "localstorage", or "auto"
  namespace?: "browser-queues" // Optional: storage namespace
});
```

### Adding Workers

```typescript
queue.addWorker(
  "job-name",                 // Job name this worker processes
  async (job, api) => {       // Worker function
    // Access job data
    console.log(job.payload);
    
    // Heartbeat to keep job alive
    await api.heartbeat();
    
    // Extend visibility timeout
    await api.extendLock(5000);
  },
  {
    concurrency?: 1,          // Number of jobs to process simultaneously
    visibilityTimeoutMs?: 30000, // How long before job is considered abandoned
    pollIntervalMs?: 500      // How often to check for abandoned jobs
  }
);
```

### Pushing Jobs

```typescript
const job = await queue.push({
  name: "job-name",           // Required: matches worker name
  payload: { /* data */ },    // Required: job data
  id?: "custom-job-id",       // Optional: custom job ID
  priority?: 0,               // Optional: lower = higher priority
  delayMs?: 5000,             // Optional: delay before processing
  attempts?: 3,               // Optional: max retry attempts
  visibilityTimeoutMs?: 30000,// Optional: job timeout
  backoff?: {                 // Optional: retry strategy
    type: "exponential",      // "fixed", "exponential", or "custom"
    delayMs: 1000
  },
  opts?: { /* metadata */ }   // Optional: custom metadata
});
```

### Queue Management

```typescript
// Get job counts
const total = await queue.count();
const waiting = await queue.count("waiting");
const failed = await queue.count("failed");

// Start/stop processing
queue.stop();   // Pause job processing
queue.start();  // Resume job processing
```

## ⚛️ React Integration

browser-queues includes comprehensive React hooks for seamless integration:

### useQueue Hook

```typescript
import { useQueue } from "browser-queues/react";

function MyComponent() {
  const { queue, loading, error } = useQueue({ 
    name: "my-queue" 
  });

  if (loading) return <div>Loading queue...</div>;
  if (error) return <div>Error: {error.message}</div>;
  
  // Use queue...
}
```

### Queue Provider Pattern

```typescript
import { QueueProvider, useQueueContext } from "browser-queues/react";

function App() {
  return (
    <QueueProvider config={{ name: "emails" }}>
      <EmailDashboard />
    </QueueProvider>
  );
}

function EmailDashboard() {
  const { queue } = useQueueContext();
  // Use queue from context...
}
```

### Worker Hook

```typescript
import { useWorker } from "browser-queues/react";

function EmailWorker() {
  useWorker({
    name: "send-email",
    handler: async (job) => {
      await sendEmail(job.payload);
    },
    options: { concurrency: 2 }
  });

  return null; // Component just registers the worker
}
```

### Job Management Hooks

```typescript
import { usePushJob, useQueueStats } from "browser-queues/react";

function Dashboard() {
  const pushJob = usePushJob();
  const stats = useQueueStats();

  const handleSendEmail = async () => {
    await pushJob({
      name: "send-email",
      payload: { to: "user@example.com" }
    });
  };

  return (
    <div>
      <pre>{JSON.stringify(stats, null, 2)}</pre>
      <button onClick={handleSendEmail}>
        Send Email
      </button>
    </div>
  );
}
```

### Delayed Jobs Hook

```typescript
import { useDelayedJob } from "browser-queues/react";

function Component() {
  // Automatically schedules a delayed job on mount
  useDelayedJob({
    name: "cleanup",
    payload: { userId: 123 },
    delayMs: 60000, // 1 minute delay
    options: { attempts: 1 }
  });

  return <div>Component mounted, cleanup scheduled!</div>;
}
```

## 🔧 Advanced Usage

### Custom Backoff Strategies

```typescript
queue.push({
  name: "api-call",
  payload: { url: "https://api.example.com" },
  attempts: 5,
  backoff: {
    type: "custom",
    fn: (attempt) => Math.min(1000 * Math.pow(2, attempt), 30000)
  }
});
```

### Job Priorities

```typescript
// High priority (processed first)
await queue.push({
  name: "urgent-task",
  payload: { urgent: true },
  priority: -10
});

// Low priority (processed last)
await queue.push({
  name: "background-task", 
  payload: { cleanup: true },
  priority: 100
});
```

### Multiple Storage Strategies

```typescript
// Force IndexedDB
const idbQueue = await createQueue({ 
  name: "persistent", 
  storage: "indexeddb" 
});

// Force LocalStorage
const lsQueue = await createQueue({ 
  name: "simple", 
  storage: "localstorage" 
});

// Auto-detect (IndexedDB preferred)
const autoQueue = await createQueue({ 
  name: "flexible", 
  storage: "auto" 
});
```

## 🔍 Job States

Jobs flow through the following states:

- **`waiting`**: Ready to be processed
- **`delayed`**: Waiting for delay timeout
- **`active`**: Currently being processed
- **`completed`**: Successfully finished
- **`failed`**: Failed after all retry attempts

```typescript
// Monitor job state transitions
const job = await queue.push({ name: "example", payload: {} });
console.log(job.state); // "waiting" or "delayed"

// Jobs automatically transition between states
// waiting → active → completed/failed
// delayed → waiting → active → completed/failed
```

## 🏗️ Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│                 │    │                  │    │                 │
│   React Hooks   │───▶│   Core Queue     │───▶│ Storage Adapters│
│                 │    │                  │    │                 │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                              │                          │
                              ▼                          ▼
                       ┌─────────────┐           ┌──────────────┐
                       │   Workers   │           │   IndexedDB  │
                       │ (Concurrent)│           │ LocalStorage │
                       └─────────────┘           └──────────────┘
```

## 🔧 Configuration

### TypeScript Configuration

Ensure your `tsconfig.json` includes:

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "lib": ["ES2020", "DOM"],
    "module": "ESNext",
    "moduleResolution": "node",
    "allowSyntheticDefaultImports": true,
    "esModuleInterop": true
  }
}
```

### React Configuration

For React applications, ensure you have React 16.8+ for hooks support:

```json
{
  "peerDependencies": {
    "react": ">=16.8.0"
  }
}
```

## 🧪 Testing

The library includes comprehensive test utilities:

```typescript
import { createQueue } from "browser-queues";

// Test job processing
const queue = await createQueue({ name: "test-queue" });

let processedJobs = [];
queue.addWorker("test-job", async (job) => {
  processedJobs.push(job.payload);
});

await queue.push({ name: "test-job", payload: { id: 1 } });

// Wait for processing
await new Promise(resolve => setTimeout(resolve, 100));
expect(processedJobs).toHaveLength(1);
```

## 🚧 Limitations

- **Browser Only**: Designed specifically for browser environments
- **Single Origin**: Storage is scoped to the current origin
- **Memory Limits**: Large queues may hit browser storage limits
- **No Clustering**: Single-instance processing (per browser tab)

## 🤝 Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Inspired by [BullMQ](https://github.com/taskforcesh/bullmq) for Redis-based job queues
- Built with modern browser APIs (IndexedDB, LocalStorage, Web Workers concepts)
- Designed for the React ecosystem with hooks-first approach

## 📚 Resources

- [API Documentation](docs/api.md)
- [Migration Guide](docs/migration.md)
- [Examples](examples/)
- [TypeScript Definitions](src/core/types.ts)

---

Made with ❤️ for the browser-first community
