import { useState } from 'react';
import PropTypes from 'prop-types';
import { Copy, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';

export function ApiKeySuccessDialog({ open, onOpenChange, apiKeyData }) {
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();

  const handleCopy = () => {
    navigator.clipboard.writeText(apiKeyData.key);
    setCopied(true);
    toast.success('API key copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleGoToApiKeys = () => {
    onOpenChange(false);
    // Navigate directly to the API Keys section to ensure tab sync
    navigate('/settings/api-keys');
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onOpenChange(false)} modal>
      <DialogContent
        className="max-w-lg bg-az-dialog"
        hideClose
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <h1 className="text-[22px] font-semibold text-foreground">API Key Created Successfully</h1>

        <div className="space-y-4">
          {/* API Key Display */}
          <div className="space-y-2 p-4 pt-8 pb-4">
            <h1 className="text-md text-foreground">User Data Api</h1>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-lg font-mono truncate text-muted-foreground">
                {apiKeyData.key}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="flex-shrink-0 p-2 rounded-sm hover:bg-accent transition-colors"
              >
                {copied ? (
                  <Check className="h-6 w-6 text-green-500" />
                ) : (
                  <Copy className="h-6 w-6" />
                )}
              </button>
            </div>
          </div>

          {/* Warning Message */}
          <p className="text-md text-muted-foreground py-2">
            This action cannot be undone. This will permanently delete your account and remove your
            data from our servers.
          </p>
        </div>

        <DialogFooter>
          <Button onClick={handleGoToApiKeys} variant="secondary" className="w-1/2 mx-auto mt-4">
            <Check className="mr-2 h-4 w-4" />
            Go to API Keys
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

ApiKeySuccessDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  apiKeyData: PropTypes.shape({
    name: PropTypes.string.isRequired,
    key: PropTypes.string.isRequired,
  }).isRequired,
};
