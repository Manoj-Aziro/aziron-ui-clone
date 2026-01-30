import { useState, useCallback, useMemo, useEffect } from 'react';
import PropTypes from 'prop-types';
import {
  Mail,
  User,
  AlertCircle,
  MessageSquare,
  Loader2,
  CheckCircle2,
  Copy,
  XCircle,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { submitSupportRequest } from '@/services/mockSupportService';
import {
  validateEmail,
  suggestSupportCategory,
  validateAndFocusErrors,
  captureErrorContext,
  MAX_DESCRIPTION_LENGTH,
  DESCRIPTION_WARNING_THRESHOLD,
  AUTO_FOCUS_DELAY_MS,
} from '@/utils/support-utils';

const ISSUE_CATEGORIES = [
  { value: 'agent_error', label: 'Agent Error' },
  { value: 'upload_issue', label: 'File Upload Issue' },
  { value: 'preview_problem', label: 'Document Preview Problem' },
  { value: 'conversion_failed', label: 'Document Conversion Failed' },
  { value: 'performance', label: 'Performance Issue' },
  { value: 'other', label: 'Other' },
];

export default function SupportModal({
  open,
  onOpenChange,
  agentId = null,
  agentName = null,
  errorDetails = null,
  conversationId = null,
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [showCloseConfirmation, setShowCloseConfirmation] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState(false);
  const [submissionFailure, setSubmissionFailure] = useState(false);
  const [failureError, setFailureError] = useState(null);
  const [ticketId, setTicketId] = useState(null);
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    category: 'agent_error',
    issueDescription: '',
  });

  // Check if form has any data entered
  const hasFormData =
    formData.username.trim() || formData.email.trim() || formData.issueDescription.trim();

  // Auto-focus first field when modal opens
  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        document.getElementById('username')?.focus();
      }, AUTO_FOCUS_DELAY_MS);
      return () => clearTimeout(timer);
    }
  }, [open]);

  // Auto-select category based on error details
  useEffect(() => {
    if (open && errorDetails?.message) {
      const suggestedCategory = suggestSupportCategory(errorDetails.message);
      setFormData((prev) => ({ ...prev, category: suggestedCategory }));
    }
  }, [open, errorDetails]);

  // Handle close attempt - show confirmation if form has data
  const handleCloseAttempt = useCallback(
    (openState) => {
      // If trying to close (openState = false) and form has data, show confirmation
      if (!openState && hasFormData && !isSubmitting) {
        setShowCloseConfirmation(true);
      } else {
        // Allow closing if no data or opening the modal
        onOpenChange(openState);
      }
    },
    [hasFormData, isSubmitting, onOpenChange]
  );

  // Confirm close - actually close the modal and reset form
  const handleConfirmClose = useCallback(() => {
    setShowCloseConfirmation(false);
    setFormData({
      username: '',
      email: '',
      category: 'agent_error',
      issueDescription: '',
    });
    setFieldErrors({});
    onOpenChange(false);
  }, [onOpenChange]);

  // Cancel close - keep modal open
  const handleCancelClose = useCallback(() => {
    setShowCloseConfirmation(false);
  }, []);

  // Copy ticket ID to clipboard
  const handleCopyTicketId = useCallback(() => {
    if (ticketId) {
      navigator.clipboard.writeText(ticketId);
      toast.success('Ticket ID copied to clipboard!');
    }
  }, [ticketId]);

  // Close success dialog and reset form
  const handleCloseSuccess = useCallback(() => {
    setSubmissionSuccess(false);
    setTicketId(null);
    setFormData({
      username: '',
      email: '',
      category: 'agent_error',
      issueDescription: '',
    });
    setFieldErrors({});
    onOpenChange(false);
  }, [onOpenChange]);

  // Close failure dialog without resetting form (allow retry)
  const handleCloseFailure = useCallback(() => {
    setSubmissionFailure(false);
    setFailureError(null);
  }, []);

  // Retry submission after failure
  const handleRetrySubmission = useCallback(() => {
    setSubmissionFailure(false);
    setFailureError(null);
    // Trigger form submission
    const form = document.querySelector('form');
    if (form) {
      form.requestSubmit();
    }
  }, []);

  // Copy error details to clipboard
  const handleCopyError = useCallback(() => {
    if (failureError) {
      const errorText = `Error: ${failureError.message}\nTimestamp: ${failureError.timestamp}\nDetails: ${failureError.details || 'No additional details'}`;
      navigator.clipboard.writeText(errorText);
      toast.success('Error details copied to clipboard');
    }
  }, [failureError]);

  const handleInputChange = useCallback(
    (field, value) => {
      // Enforce character limit for description
      if (field === 'issueDescription' && value.length > MAX_DESCRIPTION_LENGTH) {
        return;
      }

      setFormData((prev) => ({ ...prev, [field]: value }));

      // Clear field error when user starts typing
      if (fieldErrors[field]) {
        setFieldErrors((prev) => ({ ...prev, [field]: null }));
      }
    },
    [fieldErrors]
  );

  // Validate email on blur
  const handleEmailBlur = useCallback(() => {
    const email = formData.email.trim();
    if (email && !validateEmail(email)) {
      setFieldErrors((prev) => ({ ...prev, email: 'Please enter a valid email address' }));
    } else if (email) {
      // Clear error if email is valid
      setFieldErrors((prev) => ({ ...prev, email: null }));
    }
  }, [formData.email]);

  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();

      // Use consolidated validation with error focusing
      if (!validateAndFocusErrors(formData, setFieldErrors, toast.error)) {
        return;
      }

      setFieldErrors({});

      setIsSubmitting(true);

      try {
        // Capture error context if available
        const errorContext = errorDetails ? captureErrorContext(errorDetails) : null;

        const supportData = {
          ...formData,
          agentId,
          agentName,
          conversationId,
          errorDetails: errorContext
            ? {
                message: errorContext.message,
                stack: errorContext.stack,
                name: errorContext.name,
              }
            : null,
          userAgent: navigator.userAgent,
          timestamp: new Date().toISOString(),
          url: window?.location?.href || 'Unknown',
          viewport: {
            width: window?.innerWidth || 0,
            height: window?.innerHeight || 0,
          },
        };

        const response = await submitSupportRequest(supportData);

        // Show success dialog with ticket ID
        setTicketId(response.ticketId);
        setSubmissionSuccess(true);
      } catch (error) {
        console.error('Failed to submit support request:', error);

        // Capture detailed error information
        const errorDetails = {
          message: error.message || 'Unknown error occurred',
          timestamp: new Date().toISOString(),
          details: error.response?.data?.message || error.toString(),
          statusCode: error.response?.status,
        };

        setFailureError(errorDetails);
        setSubmissionFailure(true);

        // Also show toast for immediate feedback
        toast.error('Failed to submit support request', {
          description: 'Please check the error details and try again',
        });
        // Don't reset form on error so user can retry
      } finally {
        setIsSubmitting(false);
      }
    },
    [formData, agentId, agentName, conversationId, errorDetails, onOpenChange]
  );

  // Memoize auto-populated info section to prevent unnecessary re-renders
  const autoPopulatedInfo = useMemo(() => {
    if (!agentName && !conversationId) return null;

    return (
      <div className="bg-muted p-3 rounded-md space-y-1 text-sm">
        {agentName && (
          <p className="text-muted-foreground">
            <span className="font-medium">Agent:</span> {agentName}
          </p>
        )}
        {conversationId && (
          <p className="text-muted-foreground">
            <span className="font-medium">Conversation ID:</span>{' '}
            <code className="text-xs bg-background px-1 py-0.5 rounded">{conversationId}</code>
          </p>
        )}
        {errorDetails?.message && (
          <p className="text-destructive text-xs mt-2">
            <span className="font-medium">Error:</span> {errorDetails.message}
          </p>
        )}
      </div>
    );
  }, [agentName, conversationId, errorDetails]);

  return (
    <>
      <Dialog
        open={open && !submissionSuccess && !submissionFailure}
        onOpenChange={handleCloseAttempt}
      >
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-primary" />
              Contact Support
            </DialogTitle>
            <DialogDescription>
              We&apos;re here to help! Please describe the issue you&apos;re experiencing and
              we&apos;ll get back to you as soon as possible.
            </DialogDescription>
          </DialogHeader>

          {/* Screen reader status announcements */}
          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {isSubmitting && 'Submitting support request, please wait...'}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 mt-4">
            {/* Username Field */}
            <div className="space-y-2">
              <Label htmlFor="username" className="flex items-center gap-2">
                <User className="h-4 w-4" />
                Name *
              </Label>
              <Input
                id="username"
                placeholder="Your name"
                value={formData.username}
                onChange={(e) => handleInputChange('username', e.target.value)}
                disabled={isSubmitting}
                required
                className={fieldErrors.username ? 'border-destructive' : ''}
                aria-invalid={!!fieldErrors.username}
                aria-describedby={fieldErrors.username ? 'username-error' : undefined}
              />
              {fieldErrors.username && (
                <p id="username-error" className="text-xs text-destructive mt-1">
                  {fieldErrors.username}
                </p>
              )}
            </div>

            {/* Email Field */}
            <div className="space-y-2">
              <Label htmlFor="email" className="flex items-center gap-2">
                <Mail className="h-4 w-4" />
                Email *
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="your.email@example.com"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                onBlur={handleEmailBlur}
                disabled={isSubmitting}
                required
                className={fieldErrors.email ? 'border-destructive' : ''}
                aria-invalid={!!fieldErrors.email}
                aria-describedby={fieldErrors.email ? 'email-error' : undefined}
              />
              {fieldErrors.email && (
                <p id="email-error" className="text-xs text-destructive mt-1">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {/* Category Field */}
            <div className="space-y-2">
              <Label htmlFor="category">Issue Category *</Label>
              <Select
                value={formData.category}
                onValueChange={(value) => handleInputChange('category', value)}
                disabled={isSubmitting}
              >
                <SelectTrigger id="category">
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {ISSUE_CATEGORIES.map((cat) => (
                    <SelectItem key={cat.value} value={cat.value}>
                      {cat.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Auto-populated Info */}
            {autoPopulatedInfo}

            {/* Issue Description */}
            <div className="space-y-2">
              <Label htmlFor="issueDescription" className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4" />
                Issue Description *
              </Label>
              <Textarea
                id="issueDescription"
                placeholder="Please describe the issue you're experiencing in detail..."
                value={formData.issueDescription}
                onChange={(e) => handleInputChange('issueDescription', e.target.value)}
                disabled={isSubmitting}
                rows={5}
                required
                className={`resize-none ${fieldErrors.issueDescription ? 'border-destructive' : ''}`}
                aria-invalid={!!fieldErrors.issueDescription}
                aria-describedby={
                  fieldErrors.issueDescription
                    ? 'description-help description-count issueDescription-error'
                    : 'description-help description-count'
                }
                maxLength={MAX_DESCRIPTION_LENGTH}
              />
              <div className="flex justify-between items-start gap-2">
                <p id="description-help" className="text-xs text-muted-foreground">
                  Include steps to reproduce the issue if possible
                </p>
                <p
                  id="description-count"
                  className={`text-xs tabular-nums ${
                    formData.issueDescription.length >
                    MAX_DESCRIPTION_LENGTH * DESCRIPTION_WARNING_THRESHOLD
                      ? 'text-destructive font-medium'
                      : 'text-muted-foreground'
                  }`}
                  aria-live="polite"
                >
                  {formData.issueDescription.length}/{MAX_DESCRIPTION_LENGTH}
                </p>
              </div>
              {fieldErrors.issueDescription && (
                <p id="issueDescription-error" className="text-xs text-destructive mt-1">
                  {fieldErrors.issueDescription}
                </p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleCloseAttempt(false)}
                disabled={isSubmitting}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || formData.issueDescription.length === 0}
                className="flex-1"
                aria-label={isSubmitting ? 'Submitting support request' : 'Submit support request'}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  'Submit Request'
                )}
              </Button>
            </div>

            {/* Keyboard Shortcut Hint */}
            <p className="text-xs text-center text-muted-foreground mt-2">
              Press <kbd className="px-1.5 py-0.5 bg-muted rounded text-xs font-mono">Esc</kbd> to
              close
            </p>
          </form>
        </DialogContent>
      </Dialog>

      {/* Success Dialog with Ticket ID */}
      <AlertDialog open={submissionSuccess} onOpenChange={setSubmissionSuccess}>
        <AlertDialogContent className="sm:max-w-[500px]">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-green-600">
              <CheckCircle2 className="h-6 w-6" />
              Support Request Submitted
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4 pt-4">
                <div>
                  <div className="text-sm font-medium text-foreground mb-2">Your Ticket ID:</div>
                  <div className="flex items-center gap-2 p-3 bg-muted rounded-lg border">
                    <code className="flex-1 text-lg font-mono font-semibold text-foreground">
                      {ticketId}
                    </code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleCopyTicketId}
                      className="shrink-0"
                      aria-label="Copy ticket ID"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div className="text-sm text-muted-foreground">
                  <div>
                    We&apos;ll get back to you within <strong>24-48 hours</strong> at{' '}
                    <strong className="text-foreground">{formData.email}</strong>.
                  </div>
                  <div className="mt-2">
                    Please save this ticket ID for your reference when following up on your support
                    request.
                  </div>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="outline" onClick={handleCopyTicketId} className="w-full sm:w-auto">
              <Copy className="h-4 w-4 mr-2" />
              Copy Ticket ID
            </Button>
            <AlertDialogAction onClick={handleCloseSuccess} className="w-full sm:w-auto">
              Close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Failure Dialog with Error Details */}
      <AlertDialog open={submissionFailure} onOpenChange={setSubmissionFailure}>
        <AlertDialogContent className="sm:max-w-[550px]">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <XCircle className="h-6 w-6" />
              Support Request Failed
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4 pt-4">
                <div className="text-sm text-foreground">
                  We encountered an error while submitting your support request. Your information
                  has been preserved so you can try again.
                </div>

                {/* Error Details Section */}
                {failureError && (
                  <div className="space-y-2">
                    <div className="text-sm font-medium text-foreground">Error Details:</div>
                    <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg space-y-2">
                      <div className="text-sm">
                        <span className="font-medium text-foreground">Message:</span>
                        <p className="text-muted-foreground mt-1">{failureError.message}</p>
                      </div>
                      {failureError.statusCode && (
                        <div className="text-sm">
                          <span className="font-medium text-foreground">Status Code:</span>
                          <p className="text-muted-foreground mt-1">{failureError.statusCode}</p>
                        </div>
                      )}
                      <div className="text-xs text-muted-foreground">
                        <span className="font-medium">Time:</span>{' '}
                        {new Date(failureError.timestamp).toLocaleString()}
                      </div>
                    </div>
                  </div>
                )}

                {/* Alternative Contact Information */}
                <div className="p-3 bg-muted rounded-lg border">
                  <div className="text-sm font-medium text-foreground mb-2">
                    Alternative Contact:
                  </div>
                  <div className="text-sm text-muted-foreground space-y-1">
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4" />
                      <a href="mailto:support@aziron.com" className="text-primary hover:underline">
                        support@aziron.com
                      </a>
                    </div>
                    <div className="text-xs mt-2">
                      You can email us directly if the issue persists. Please include the error
                      details above in your email.
                    </div>
                  </div>
                </div>

                {/* Troubleshooting Tips */}
                <div className="text-xs text-muted-foreground space-y-1">
                  <div className="font-medium text-foreground">Troubleshooting tips:</div>
                  <ul className="list-disc list-inside space-y-0.5 ml-2">
                    <li>Check your internet connection</li>
                    <li>Try again in a few moments</li>
                    <li>Clear your browser cache and retry</li>
                    <li>Use a different browser if the issue persists</li>
                  </ul>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={handleCopyError}
              className="w-full sm:w-auto"
              disabled={!failureError}
            >
              <Copy className="h-4 w-4 mr-2" />
              Copy Error Details
            </Button>
            <div className="flex gap-2 w-full sm:w-auto">
              <AlertDialogCancel onClick={handleCloseFailure} className="flex-1 sm:flex-initial">
                Close
              </AlertDialogCancel>
              <AlertDialogAction onClick={handleRetrySubmission} className="flex-1 sm:flex-initial">
                <RefreshCw className="h-4 w-4 mr-2" />
                Retry
              </AlertDialogAction>
            </div>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmation Dialog for Closing */}
      <AlertDialog open={showCloseConfirmation} onOpenChange={setShowCloseConfirmation}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close Support Form?</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved changes in the form. Are you sure you want to close? All entered
              information will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelClose}>Continue Editing</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmClose}>Close Form</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

SupportModal.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  agentId: PropTypes.string,
  agentName: PropTypes.string,
  errorDetails: PropTypes.shape({
    message: PropTypes.string,
    timestamp: PropTypes.string,
    stack: PropTypes.string,
  }),
  conversationId: PropTypes.string,
};
