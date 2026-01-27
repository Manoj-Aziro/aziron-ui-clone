import { useState, useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Mail, User, AlertCircle, MessageSquare, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { validateSupportForm } from '@/utils';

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
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    category: 'agent_error',
    issueDescription: '',
  });

  const handleInputChange = useCallback((field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  }, []);

  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();

      // Validation
      const validation = validateSupportForm(formData);
      if (!validation.isValid) {
        toast.error(validation.error);
        return;
      }

      setIsSubmitting(true);

      try {
        const supportData = {
          ...formData,
          agentId,
          agentName,
          conversationId,
          errorDetails: errorDetails
            ? {
                message: errorDetails.message || 'Unknown error',
                timestamp: errorDetails.timestamp || new Date().toISOString(),
                stack: errorDetails.stack || null,
              }
            : null,
          userAgent: navigator.userAgent,
          timestamp: new Date().toISOString(),
        };

        const response = await submitSupportRequest(supportData);

        toast.success('Support request submitted successfully!', {
          description: `Ticket ID: ${response.ticketId}. Our team will get back to you soon.`,
        });

        // Reset form and close modal
        setFormData({
          username: '',
          email: '',
          category: 'agent_error',
          issueDescription: '',
        });
        onOpenChange(false);
      } catch (error) {
        console.error('Failed to submit support request:', error);
        toast.error('Failed to submit support request', {
          description: 'Please try again or contact us directly at support@aziron.com',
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
    <Dialog open={open} onOpenChange={onOpenChange}>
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
            />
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
              disabled={isSubmitting}
              required
            />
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
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground">
              Include steps to reproduce the issue if possible
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="flex-1">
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
        </form>
      </DialogContent>
    </Dialog>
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
