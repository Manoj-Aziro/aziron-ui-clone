import { useState } from 'react';
import PropTypes from 'prop-types';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { provisionIDEPod, clearProvisionError } from '@/redux/slices/pulseIDESlice';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { AlertCircle, ChevronDown, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const TIERS = [
  { value: 'small', label: 'Small', specs: '1 CPU · 2 GB RAM', description: 'Browse & review code' },
  { value: 'medium', label: 'Medium', specs: '2 CPU · 4 GB RAM', description: 'General development' },
  { value: 'large', label: 'Large', specs: '4 CPU · 8 GB RAM', description: 'Heavy builds & testing' },
];

export function IDEProvisionModal({ open, onOpenChange }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { provisioning, provisionError } = useSelector((s) => s.pulseIDE);

  const [tier, setTier] = useState('medium');
  const [repoUrl, setRepoUrl] = useState('');
  const [gitToken, setGitToken] = useState('');
  const [baseImage, setBaseImage] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    dispatch(clearProvisionError());

    const payload = {
      resource_tier: tier,
      ...(repoUrl.trim() && { repo_url: repoUrl.trim() }),
      ...(gitToken.trim() && { git_token: gitToken.trim() }),
      ...(baseImage.trim() && { base_image: baseImage.trim() }),
      fusionx_backend_url: import.meta.env.VITE_BACKEND_BASE_URL || window.location.origin,
    };

    try {
      const pod = await dispatch(provisionIDEPod(payload)).unwrap();
      onOpenChange(false);
      navigate(`/workspace/${pod.pulse_id}`);
    } catch {
      // error shown from redux state
    }
  };

  const handleClose = () => {
    if (!provisioning) {
      dispatch(clearProvisionError());
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New Workspace</DialogTitle>
          <DialogDescription>
            Spin up a VS Code environment with FusionX pre-installed.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Resource tier */}
          <div className="space-y-2">
            <Label>Resource tier</Label>
            <div className="grid grid-cols-3 gap-2">
              {TIERS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setTier(t.value)}
                  className={cn(
                    'flex flex-col items-start rounded-lg border p-3 text-left text-sm transition-colors',
                    tier === t.value
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-primary/50'
                  )}
                >
                  <span className="font-medium">{t.label}</span>
                  <span className="text-xs text-muted-foreground mt-0.5">{t.specs}</span>
                  <span className="text-xs text-muted-foreground mt-1">{t.description}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Repository URL */}
          <div className="space-y-2">
            <Label htmlFor="repo-url">Repository URL <span className="text-muted-foreground">(optional)</span></Label>
            <Input
              id="repo-url"
              type="url"
              placeholder="https://github.com/org/repo"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
            />
          </div>

          {/* Git token — only shown when repo URL is provided */}
          {repoUrl.trim() && (
            <div className="space-y-2">
              <Label htmlFor="git-token">
                Git token <span className="text-muted-foreground">(session only — not persisted)</span>
              </Label>
              <Input
                id="git-token"
                type="password"
                placeholder="ghp_..."
                value={gitToken}
                onChange={(e) => setGitToken(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                For private repos. Store long-lived tokens in{' '}
                <a href="/vaults" className="underline">Vaults</a> instead.
              </p>
            </div>
          )}

          {/* Advanced */}
          <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
            <CollapsibleTrigger asChild>
              <button type="button" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <ChevronDown className={cn('h-3 w-3 transition-transform', advancedOpen && 'rotate-180')} />
                Advanced
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-3 space-y-2">
              <Label htmlFor="base-image">Container image</Label>
              <Input
                id="base-image"
                placeholder="aziron/code-server-fusionx:latest"
                value={baseImage}
                onChange={(e) => setBaseImage(e.target.value)}
              />
            </CollapsibleContent>
          </Collapsible>

          {/* Error */}
          {provisionError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="ml-2">{provisionError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={handleClose} disabled={provisioning}>
              Cancel
            </Button>
            <Button type="submit" disabled={provisioning}>
              {provisioning && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {provisioning ? 'Creating…' : 'Create workspace'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

IDEProvisionModal.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
};

export default IDEProvisionModal;
