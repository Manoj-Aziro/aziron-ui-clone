import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { Loader2, X, Search, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ApiKeySuccessDialog } from './ApiKeySuccessDialog';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const initialFormState = {
  apiName: '',
  description: '',
  category: '',
  accessLevel: 'all-users',
  assignedUsers: [],
  userSearch: '',
};

const CATEGORY_OPTIONS = [
  'Authentication',
  'Testing',
  'Analytics',
  'Payment',
  'Mobile',
  'Integration',
  'Admin',
  'Portal',
];

const ACCESS_LEVEL_OPTIONS = [
  {
    value: 'all-users',
    label: 'All Users',
    description: 'Grant access to all users in the organization',
  },
  {
    value: 'restricted-users',
    label: 'Restricted Users',
    description: 'Restrict access to specific users only',
  },
];

// Mock user data for assignment
const MOCK_USERS = [
  { id: 1, name: 'John Doe', email: 'john.doe@example.com', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=John' },
  { id: 2, name: 'Jane Smith', email: 'jane.smith@example.com', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Jane' },
  { id: 3, name: 'Alice Johnson', email: 'alice.johnson@example.com', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Alice' },
  { id: 4, name: 'Bob Wilson', email: 'bob.wilson@example.com', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Bob' },
  { id: 5, name: 'Charlie Brown', email: 'charlie.brown@example.com', avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Charlie' },
];

export function CreateApiKeyDialog({ open, onOpenChange, onApiKeyCreated }) {
  const [form, setForm] = useState(initialFormState);
  const [errors, setErrors] = useState({});
  const [isCreating, setIsCreating] = useState(false);
  const [successDialogOpen, setSuccessDialogOpen] = useState(false);
  const [createdApiKey, setCreatedApiKey] = useState(null);

  // Reset state helper
  const resetState = useCallback(() => {
    setForm(initialFormState);
    setErrors({});
    setIsCreating(false);
  }, []);

  // Reset form when dialog closes
  useEffect(() => {
    if (!open) {
      resetState();
    }
  }, [open, resetState]);

  const handleDialogOpenChange = useCallback(
    (nextOpen) => {
      if (!nextOpen) resetState();
      onOpenChange?.(nextOpen);
    },
    [onOpenChange, resetState]
  );

  const validate = useCallback((values) => {
    const validationErrors = {};

    if (!values.apiName.trim()) {
      validationErrors.apiName = 'API Name is required.';
    }

    if (!values.category) {
      validationErrors.category = 'Please select a category.';
    }

    return validationErrors;
  }, []);

  const handleFieldChange = useCallback((field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  }, []);

  const handleUserSelect = useCallback((user) => {
    setForm((prev) => {
      const isAlreadySelected = prev.assignedUsers.some((u) => u.id === user.id);
      if (isAlreadySelected) return prev;
      return { ...prev, assignedUsers: [...prev.assignedUsers, user], userSearch: '' };
    });
  }, []);

  const handleUserRemove = useCallback((userId) => {
    setForm((prev) => ({
      ...prev,
      assignedUsers: prev.assignedUsers.filter((u) => u.id !== userId),
    }));
  }, []);

  const filteredUsers = MOCK_USERS.filter((user) => {
    const searchLower = form.userSearch.toLowerCase();
    const isNotSelected = !form.assignedUsers.some((u) => u.id === user.id);
    return (
      isNotSelected &&
      (user.name.toLowerCase().includes(searchLower) ||
        user.email.toLowerCase().includes(searchLower))
    );
  });

  const handleCreateApiKey = useCallback(async () => {
    const validationErrors = validate(form);
    if (Object.values(validationErrors).some(Boolean)) {
      setErrors(validationErrors);
      return;
    }

    setIsCreating(true);
    setErrors({});

    try {
      // Simulate API call - replace with actual API call
      await new Promise((resolve) => setTimeout(resolve, 1000));

      const generatedKey = `sk_${Math.random().toString(36).substring(2, 15)}${Math.random().toString(36).substring(2, 15)}***${Math.random().toString(36).substring(2, 5)}`;

      const newApiKey = {
        id: Date.now(),
        name: form.apiName.trim(),
        description: form.description.trim(),
        category: form.category,
        access: form.accessLevel.replace('-', ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
        lastUsed: new Date().toISOString().split('T')[0],
        users: 0,
        status: 'Active',
      };

      onApiKeyCreated?.(newApiKey);
      handleDialogOpenChange(false);
      
      // Show success dialog
      setCreatedApiKey({
        name: form.apiName.trim(),
        key: generatedKey,
      });
      setSuccessDialogOpen(true);
    } catch (error) {
      const errorMessage =
        error?.response?.data?.message ||
        error?.message ||
        'Unable to create API Key. Please try again.';
      toast.error(errorMessage);
    } finally {
      setIsCreating(false);
    }
  }, [form, handleDialogOpenChange, onApiKeyCreated, validate]);

  return (
    <>
      <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="max-w-2xl dark:bg-az-dialog">
        <DialogHeader>
          <DialogTitle>Create API Key</DialogTitle>
          <DialogDescription>
            Securely generate and manage access for integrations.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {/* API Name */}
          <div className="space-y-2">
            <Label htmlFor="api-name">API Name</Label>
            <Input
              id="api-name"
              placeholder="Enter API name"
              value={form.apiName}
              onChange={(e) => handleFieldChange('apiName', e.target.value)}
              className='dark:bg-az-accent'
            />
            {errors.apiName && <p className="text-sm text-destructive">{errors.apiName}</p>}
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="api-description">Description</Label>
            <Textarea
              id="api-description"
              placeholder="Describe the purpose of this API key"
              value={form.description}
              onChange={(e) => handleFieldChange('description', e.target.value)}
              rows={3}
              className='dark:bg-az-accent'
            />
          </div>

          {/* Category */}
          <div className="space-y-2">
            <Label htmlFor="api-category">Category</Label>
            <Select
              value={form.category}
              onValueChange={(value) => handleFieldChange('category', value)}
            >
              <SelectTrigger id="api-category" className="w-full dark:bg-az-accent">
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {CATEGORY_OPTIONS.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {errors.category && <p className="text-sm text-destructive">{errors.category}</p>}
          </div>

          {/* Access Level */}
          <div className="space-y-2">
            <Label>Access Level</Label>
            <RadioGroup
              className="flex"
              value={form.accessLevel}
              onValueChange={(value) => handleFieldChange('accessLevel', value)}
            >
              {ACCESS_LEVEL_OPTIONS.map((option) => (
                <div key={option.value} className="flex items-start space-x-2 py-2 w-1/2">
                  <RadioGroupItem value={option.value} id={option.value} className="mt-0.5" />
                  <div className="flex flex-col">
                    <Label htmlFor={option.value} className="font-normal cursor-pointer">
                      {option.label}
                    </Label>
                    <p className="text-xs text-muted-foreground">{option.description}</p>
                  </div>
                </div>
              ))}
            </RadioGroup>
          </div>

          {/* User Assignment - Show only when restricted-users is selected */}
          {form.accessLevel === 'restricted-users' && (
            <div className="space-y-3">
              <Label htmlFor="assign-users">Assign Users</Label>
              <Popover open={!!form.userSearch && filteredUsers.length > 0}>
                <PopoverTrigger asChild>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="assign-users"
                      placeholder="Search users by name or email..."
                      value={form.userSearch}
                      onChange={(e) => handleFieldChange('userSearch', e.target.value)}
                      className="dark:bg-az-accent pl-9"
                    />
                  </div>
                </PopoverTrigger>
                <PopoverContent 
                  className="w-[var(--radix-popover-trigger-width)] p-0" 
                  align="start"
                  sideOffset={4}
                  style={{ zIndex: 400 }}
                >
                  <div className="max-h-[200px] overflow-y-auto">
                    {filteredUsers.map((user) => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => handleUserSelect(user)}
                        className="w-full flex items-center gap-3 p-3 hover:bg-accent text-left transition-colors"
                      >
                        <img
                          src={user.avatar}
                          alt={user.name}
                          className="h-8 w-8 rounded-full"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{user.name}</p>
                          <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>

              {/* Selected Users */}
              {form.assignedUsers.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    {form.assignedUsers.length} user{form.assignedUsers.length !== 1 ? 's' : ''} assigned
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {form.assignedUsers.map((user) => (
                      <Chip key={user.id} user={user} onRemove={handleUserRemove} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className='mt-4'>
          <Button
            variant="outline"
            onClick={() => handleDialogOpenChange(false)}
            disabled={isCreating}
            className="dark:bg-az-accent"
          >
            <X className="mr-2 h-4 w-4" />
            Cancel
          </Button>
          <Button onClick={handleCreateApiKey} disabled={isCreating} variant="primary">
            {isCreating ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
            Create API Key
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    {createdApiKey && (
      <ApiKeySuccessDialog
        open={successDialogOpen}
        onOpenChange={setSuccessDialogOpen}
        apiKeyData={createdApiKey}
      />
    )}
    </>
  );
}

CreateApiKeyDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
  onApiKeyCreated: PropTypes.func,
};
