import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Bell, AlertCircle } from 'lucide-react';

/**
 * Notification Settings Page
 *
 * V1 Stub: This page is a placeholder for future expansion.
 * Full preferences UI deferred to v2.
 *
 * Future enhancements:
 * - Notification delivery channels (email, teams, slack, etc.)
 * - Notification type filters (approvals, security, agent_events, etc.)
 * - Quiet hours configuration
 * - Notification retention policies
 */
export default function NotificationSettings() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background py-8 px-4">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 text-primary hover:text-primary/80 mb-4 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-sm font-medium">Back</span>
          </button>

          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-lg bg-primary/10">
              <Bell className="w-5 h-5 text-primary" />
            </div>
            <h1 className="text-3xl font-bold">Notification Settings</h1>
          </div>
          <p className="text-muted-foreground mt-2">
            Customize how you receive and manage notifications
          </p>
        </div>

        {/* Content */}
        <div className="space-y-6">
          {/* Info Banner */}
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 flex gap-3">
            <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-medium text-blue-900">Coming Soon</h3>
              <p className="text-sm text-blue-800 mt-1">
                Advanced notification preferences and customization options will be available in the
                next release.
              </p>
            </div>
          </div>

          {/* Feature Preview Cards */}
          <div className="grid grid-cols-1 gap-4">
            {/* Delivery Channels */}
            <div className="rounded-lg border border-border p-6">
              <div className="flex items-start gap-3 mb-3">
                <div className="p-2 rounded bg-secondary">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="font-medium">Delivery Channels</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Choose how to receive notifications: in-app, email, Teams, Slack, or other
                    channels
                  </p>
                </div>
              </div>
            </div>

            {/* Notification Types */}
            <div className="rounded-lg border border-border p-6">
              <div className="flex items-start gap-3 mb-3">
                <div className="p-2 rounded bg-secondary">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="font-medium">Notification Types</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Filter notifications by type: approvals, security alerts, agent events, flow
                    events, and more
                  </p>
                </div>
              </div>
            </div>

            {/* Quiet Hours */}
            <div className="rounded-lg border border-border p-6">
              <div className="flex items-start gap-3 mb-3">
                <div className="p-2 rounded bg-secondary">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v4l3 2m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="font-medium">Quiet Hours</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Set quiet hours when you don&apos;t want to receive non-critical notifications
                  </p>
                </div>
              </div>
            </div>

            {/* Retention Policy */}
            <div className="rounded-lg border border-border p-6">
              <div className="flex items-start gap-3 mb-3">
                <div className="p-2 rounded bg-secondary">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v4l3 2m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                </div>
                <div>
                  <h3 className="font-medium">Retention Policy</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Control how long notifications are stored and automatically cleaned up
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Current Features */}
          <div className="rounded-lg border border-green-200 bg-green-50 p-6 mt-8">
            <h3 className="font-medium text-green-900 mb-4">Currently Available</h3>
            <ul className="space-y-2 text-sm text-green-800">
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>Real-time notification streaming via SSE</span>
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>Persistent notification storage in database</span>
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>In-panel action execution (approve/reject/snooze)</span>
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>Notification categorization (approvals, security, etc.)</span>
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>Multi-tab synchronization via SSE</span>
              </li>
            </ul>
          </div>

          {/* CTA */}
          <div className="flex gap-3 pt-4">
            <Button onClick={() => navigate(-1)} className="flex-1">
              Go Back
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
