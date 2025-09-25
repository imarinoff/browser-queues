/**
 * Basic usage example for browser-queues
 * This example demonstrates the core functionality of the library
 */

import { createQueue } from '../src/index.js';

// Example interface for email jobs
interface EmailJob {
  to: string;
  subject: string;
  body: string;
  priority?: 'high' | 'normal' | 'low';
}

// Example interface for cleanup jobs
interface CleanupJob {
  type: string;
}

async function basicExample() {
  // Create a queue - using unknown for mixed job types in this demo
  const emailQueue = await createQueue({ 
    name: "email-processor",
    tickIntervalMs: 100 // Check for jobs every 100ms
  });

  // Add an email worker
  emailQueue.addWorker(
    "send-email",
    async (job, api) => {
      console.log(`📧 Processing email job ${job.id}`);
      console.log(`   To: ${(job.payload as EmailJob).to}`);
      console.log(`   Subject: ${(job.payload as EmailJob).subject}`);
      
      try {
        // Simulate email sending with heartbeat
        await api.heartbeat();
        
        // Simulate processing time
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        console.log(`✅ Email sent successfully to ${(job.payload as EmailJob).to}`);
      } catch (error) {
        console.error(`❌ Failed to send email:`, error);
        throw error; // This will trigger retry logic
      }
    },
    {
      concurrency: 2, // Process up to 2 emails simultaneously
      visibilityTimeoutMs: 30000, // 30 second timeout
      pollIntervalMs: 500
    }
  );

  // Add a background cleanup worker
  emailQueue.addWorker(
    "cleanup",
    async (job) => {
      console.log(`🧹 Running cleanup task: ${(job.payload as CleanupJob).type}`);
      await new Promise(resolve => setTimeout(resolve, 500));
      console.log(`✅ Cleanup completed`);
    },
    { concurrency: 1 }
  );

  // Queue some email jobs
  const emailJobs = [
    {
      to: "alice@example.com",
      subject: "Welcome to our service!",
      body: "Thanks for signing up!"
    },
    {
      to: "bob@example.com", 
      subject: "Password reset requested",
      body: "Click here to reset your password"
    },
    {
      to: "charlie@example.com",
      subject: "Weekly newsletter",
      body: "Here's what happened this week..."
    }
  ];

  // Push jobs to the queue
  for (const email of emailJobs) {
    await emailQueue.push({
      name: "send-email",
      payload: email,
      attempts: 3,
      backoff: {
        type: "exponential",
        delayMs: 1000
      }
    });
  }

  // Add a delayed cleanup job
  await emailQueue.push({
    name: "cleanup",
    payload: { type: "temp-files" },
    delayMs: 5000, // Run cleanup after 5 seconds
    metadata: { priority: "background" }
  });

  // Add a high-priority email
  await emailQueue.push({
    name: "send-email",
    payload: {
      to: "urgent@example.com",
      subject: "URGENT: System maintenance",
      body: "The system will be down for maintenance in 10 minutes."
    },
    priority: -10, // High priority (negative numbers = higher priority)
    attempts: 5
  });

  console.log("📋 Jobs queued successfully!");

  // Monitor queue stats
  const showStats = async () => {
    const stats = {
      total: await emailQueue.count(),
      waiting: await emailQueue.count("waiting"),
      delayed: await emailQueue.count("delayed"),
      active: await emailQueue.count("active"),
      completed: await emailQueue.count("completed"),
      failed: await emailQueue.count("failed")
    };
    
    console.log("📊 Queue Stats:", stats);
  };

  // Show stats every 2 seconds
  const statsInterval = setInterval(showStats, 2000);
  
  // Show initial stats
  await showStats();

  // Clean up after 15 seconds
  setTimeout(() => {
    clearInterval(statsInterval);
    emailQueue.stop();
    console.log("🛑 Queue stopped");
  }, 15000);
}

// Example of error handling and retry
async function retryExample() {
  const queue = await createQueue({ name: "retry-demo" });

  let attemptCount = 0;
  
  queue.addWorker(
    "flaky-job",
    async (job) => {
      attemptCount++;
      console.log(`🔄 Attempt #${attemptCount} for job ${job.id}`);
      
      // Simulate 70% failure rate
      if (Math.random() < 0.7) {
        throw new Error(`Simulated failure on attempt ${attemptCount}`);
      }
      
      console.log(`✅ Success on attempt ${attemptCount}!`);
      attemptCount = 0; // Reset for next job
    },
    { concurrency: 1 }
  );

  // Queue a job that will likely fail a few times
  await queue.push({
    name: "flaky-job",
    payload: { data: "test" },
    attempts: 5,
    backoff: {
      type: "exponential",
      delayMs: 1000
    }
  });

  console.log("🎯 Flaky job queued - watch it retry on failures!");
  
  setTimeout(() => {
    queue.stop();
    console.log("🛑 Retry demo stopped");
  }, 20000);
}

// Run the examples
if (typeof window !== 'undefined') {
  // Browser environment
  console.log("🌐 Running browser-queues examples in browser");
  basicExample().catch(console.error);
  
  // Run retry example after basic example
  setTimeout(() => {
    retryExample().catch(console.error);
  }, 16000);
} else {
  console.log("⚠️ This example is designed for browser environments");
}
