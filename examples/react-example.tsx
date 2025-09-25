/**
 * React integration example for browser-queues
 * This example shows how to use the React hooks with the queue system
 */

import React, { useState } from 'react';
import { 
  QueueProvider, 
  useWorker, 
  usePushJob, 
  useQueueStats,
  useDelayedJob
} from '../src/react/hooks.js';

interface EmailPayload {
  to: string;
  subject: string;
  body: string;
}

interface NotificationPayload {
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

// Email worker component
function EmailWorker() {
  useWorker<EmailPayload>({
    name: "send-email",
    handler: async (job, api) => {
      console.log(`📧 Sending email to ${job.payload.to}`);
      
      // Simulate email sending
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Send heartbeat during processing
      await api.heartbeat();
      
      console.log(`✅ Email sent successfully to ${job.payload.to}`);
    },
    options: {
      concurrency: 2,
      visibilityTimeoutMs: 30000
    }
  });

  return null; // This component only registers the worker
}

// Notification worker component
function NotificationWorker() {
  useWorker<NotificationPayload>({
    name: "show-notification",
    handler: async (job) => {
      const { message, type } = job.payload;
      
      // Simulate showing a browser notification
      console.log(`🔔 ${type.toUpperCase()}: ${message}`);
      
      // In a real app, you might use the Notification API here
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(`${type.toUpperCase()}`, { body: message });
      }
    },
    options: { concurrency: 1 }
  });

  return null;
}

// Main dashboard component
function Dashboard() {
  const pushJob = usePushJob();
  const stats = useQueueStats(undefined, 1000); // Update every second
  const [emailForm, setEmailForm] = useState({
    to: '',
    subject: '',
    body: ''
  });

  // Schedule a cleanup job when component mounts
  useDelayedJob({
    name: "cleanup",
    payload: { type: 'dashboard-cleanup' },
    delayMs: 10000, // 10 seconds after mount
    options: { attempts: 1 }
  });

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!emailForm.to || !emailForm.subject) {
      alert('Please fill in required fields');
      return;
    }

    try {
      await pushJob({
        name: "send-email",
        payload: emailForm,
        attempts: 3,
        backoff: {
          type: "exponential",
          delayMs: 1000
        }
      });

      // Show success notification
      await pushJob({
        name: "show-notification",
        payload: {
          message: `Email queued for ${emailForm.to}`,
          type: 'success'
        }
      });

      // Reset form
      setEmailForm({ to: '', subject: '', body: '' });
    } catch (error) {
      console.error('Failed to queue email:', error);
      
      // Show error notification
      await pushJob({
        name: "show-notification",
        payload: {
          message: 'Failed to queue email',
          type: 'error'
        }
      });
    }
  };

  const handleSendBulkEmails = async () => {
    const recipients = [
      'user1@example.com',
      'user2@example.com', 
      'user3@example.com',
      'user4@example.com',
      'user5@example.com'
    ];

    for (const recipient of recipients) {
      await pushJob({
        name: "send-email",
        payload: {
          to: recipient,
          subject: 'Bulk Newsletter',
          body: 'This is a bulk email sent via the queue system!'
        },
        priority: 5, // Lower priority than individual emails
        attempts: 2
      });
    }

    await pushJob({
      name: "show-notification",
      payload: {
        message: `${recipients.length} bulk emails queued`,
        type: 'info'
      }
    });
  };

  const handleTestFailure = async () => {
    // Queue a job that will fail to demonstrate retry logic
    await pushJob({
      name: "failing-job",
      payload: { shouldFail: true },
      attempts: 3,
      backoff: {
        type: "exponential",
        delayMs: 2000
      }
    });
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">Browser Queues Dashboard</h1>
      
      {/* Queue Stats */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-8">
        {stats && Object.entries(stats).map(([key, value]) => (
          <div key={key} className="bg-gray-100 p-4 rounded-lg text-center">
            <div className="text-2xl font-bold text-blue-600">{value}</div>
            <div className="text-sm text-gray-600 capitalize">{key}</div>
          </div>
        ))}
      </div>

      {/* Email Form */}
      <div className="bg-white p-6 rounded-lg shadow-md mb-6">
        <h2 className="text-xl font-semibold mb-4">Send Email</h2>
        <form onSubmit={handleSendEmail} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              To (Email Address) *
            </label>
            <input
              type="email"
              value={emailForm.to}
              onChange={(e) => setEmailForm(prev => ({ ...prev, to: e.target.value }))}
              className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2"
              required
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Subject *
            </label>
            <input
              type="text"
              value={emailForm.subject}
              onChange={(e) => setEmailForm(prev => ({ ...prev, subject: e.target.value }))}
              className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2"
              required
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Body
            </label>
            <textarea
              value={emailForm.body}
              onChange={(e) => setEmailForm(prev => ({ ...prev, body: e.target.value }))}
              className="mt-1 block w-full border border-gray-300 rounded-md px-3 py-2"
              rows={4}
            />
          </div>
          
          <button
            type="submit"
            className="bg-blue-500 text-white px-4 py-2 rounded-md hover:bg-blue-600"
          >
            Queue Email
          </button>
        </form>
      </div>

      {/* Action Buttons */}
      <div className="space-x-4">
        <button
          onClick={handleSendBulkEmails}
          className="bg-green-500 text-white px-4 py-2 rounded-md hover:bg-green-600"
        >
          Send 5 Bulk Emails
        </button>
        
        <button
          onClick={handleTestFailure}
          className="bg-red-500 text-white px-4 py-2 rounded-md hover:bg-red-600"
        >
          Test Retry Logic
        </button>
      </div>

      {/* Instructions */}
      <div className="mt-8 p-4 bg-blue-50 rounded-lg">
        <h3 className="font-semibold text-blue-800 mb-2">Instructions:</h3>
        <ul className="text-blue-700 space-y-1 text-sm">
          <li>• Watch the stats update in real-time as jobs are processed</li>
          <li>• Open browser console to see job processing logs</li>
          <li>• Individual emails have higher priority than bulk emails</li>
          <li>• Failed jobs will retry with exponential backoff</li>
          <li>• A cleanup job is scheduled 10 seconds after this component mounts</li>
        </ul>
      </div>
    </div>
  );
}

// Worker component for the failing job test
function FailingJobWorker() {
  useWorker({
    name: "failing-job",
    handler: async (job) => {
      console.log(`💥 Attempting failing job (attempt ${job.attemptsMade + 1}/${job.attempts})`);
      
      // Always fail on first two attempts, succeed on third
      if (job.attemptsMade < 2) {
        throw new Error(`Simulated failure (attempt ${job.attemptsMade + 1})`);
      }
      
      console.log(`✅ Failing job succeeded on attempt ${job.attemptsMade + 1}`);
    },
    options: { concurrency: 1 }
  });

  return null;
}

// Cleanup worker
function CleanupWorker() {
  useWorker({
    name: "cleanup",
    handler: async (job) => {
      console.log(`🧹 Running cleanup: ${job.payload.type}`);
      await new Promise(resolve => setTimeout(resolve, 1000));
      console.log(`✅ Cleanup completed: ${job.payload.type}`);
    },
    options: { concurrency: 1 }
  });

  return null;
}

// Main App component
export default function App() {
  return (
    <QueueProvider config={{ 
      name: "email-queue",
      tickIntervalMs: 200
    }}>
      {/* Register all workers */}
      <EmailWorker />
      <NotificationWorker />
      <FailingJobWorker />
      <CleanupWorker />
      
      {/* Main UI */}
      <Dashboard />
    </QueueProvider>
  );
}

// Usage instructions for this example:
/*
1. Install dependencies:
   npm install react react-dom @types/react

2. Set up a React project with this component

3. Make sure to include Tailwind CSS or replace with your own styles

4. The component will automatically:
   - Set up workers for different job types
   - Allow queuing of email jobs through the UI
   - Show real-time queue statistics
   - Demonstrate retry logic and error handling
   
5. Open browser console to see detailed job processing logs
*/
