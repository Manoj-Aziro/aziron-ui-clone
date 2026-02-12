import { useState } from 'react';
import PropTypes from 'prop-types';
import { ArrowLeft, ChevronLeft, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export function ViewApiKeyDialog({ open, onOpenChange, apiKey }) {
  const [activeTab, setActiveTab] = useState('overview');

  if (!apiKey) return null;

  // Calculate relative time
  const getRelativeTime = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInMs = now - date;
    const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24));
    
    if (diffInDays === 0) return 'Today';
    if (diffInDays === 1) return '1 day ago';
    if (diffInDays < 7) return `${diffInDays} days ago`;
    if (diffInDays < 30) return `${Math.floor(diffInDays / 7)} weeks ago`;
    if (diffInDays < 365) return `${Math.floor(diffInDays / 30)} months ago`;
    return `${Math.floor(diffInDays / 365)} years ago`;
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-az-dialog">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 pr-2 pl-0 text-muted-foreground hover:text-foreground"
            >
              {/* <ArrowLeft className="h-4 w-4 mr-1" /> */}
              <ChevronLeft className="h-4 w-4" />

              Back to API Keys
            </Button>
          </div>
          <DialogTitle className="text-2xl">{apiKey.name}</DialogTitle>
          <p className="text-sm text-muted-foreground">{apiKey.description || 'Connect your integration'}</p>
          
          {/* Status and Info Row */}
          <div className="flex items-center gap-4 pt-3 text-sm">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1.5">
                    <Info className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Status</span>
                    {/* <Badge variant={apiKey.status === 'Active' ? 'success' : 'inactive'}> */}
                      {apiKey.status}
                    {/* </Badge> */}
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Current API key status</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1.5">
                    <Info className="h-4 w-4 text-muted-foreground" />
                    <span className="text-muted-foreground">Access</span>
                    <span className="font-medium">{apiKey.access}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Access level configuration</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Created</span>
              <span className="font-medium">{formatDate(apiKey.lastUsed)}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Created</span>
              <span className="font-medium">{getRelativeTime(apiKey.lastUsed)}</span>
            </div>
          </div>
        </DialogHeader>

        {/* Horizontal Separator */}
        <div className="border-t border-border my-4" />

        {/* Tabs Section */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="w-full justify-start bg-transparent border-b border-border rounded-none h-auto p-0">
            <TabsTrigger 
              value="overview" 
              className="rounded-none border-b-2 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none bg-card"
            >
              Overview
            </TabsTrigger>
            <TabsTrigger 
              value="users-groups" 
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              Users & Groups
            </TabsTrigger>
            <TabsTrigger 
              value="activity-logs" 
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none"
            >
              Activity Logs
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6 mt-6">
            <div className="flex flex-col gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">API Key ID</label>
                  <code className="text-sm font-mono px-3 py-2 rounded-md flex-1 truncate">
                    jnsdnaskdas***kj
                  </code>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Category</label>
                  <span>{apiKey.category}</span>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Access Level</label>
                {/* <div className="text-sm px-3 py-2 rounded-md bg-muted"> */}
                  {apiKey.access}
                {/* </div> */}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Last Used</label>
                  {getRelativeTime(apiKey.lastUsed)}
              </div>
            </div>
          </TabsContent>

          {/* Users & Groups Tab */}
          <TabsContent value="users-groups" className="space-y-4 mt-6">
            <div className="text-center py-12 text-muted-foreground">
              <p>No users or groups assigned yet</p>
            </div>
          </TabsContent>

          {/* Activity Logs Tab */}
          <TabsContent value="activity-logs" className="space-y-4 mt-6">
            <div className="text-center py-12 text-muted-foreground">
              <p>No activity logs available</p>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

ViewApiKeyDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  apiKey: PropTypes.shape({
    id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
    name: PropTypes.string.isRequired,
    description: PropTypes.string,
    category: PropTypes.string.isRequired,
    access: PropTypes.string.isRequired,
    lastUsed: PropTypes.string.isRequired,
    status: PropTypes.string.isRequired,
  }),
};
