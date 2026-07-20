import { useState } from 'react';
import { ChevronDown, GitBranch, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';

import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { pulseApi } from '@/services/pulseApiService';

// BranchSelect renders a connection's base/default branch as an inline dropdown that auto-saves on
// change. Branch names are fetched lazily on first open (so the linked list does not fan out a GitHub
// call per row) and the current branch is always present so the trigger shows it before the list
// loads. onChange reflects the persisted value back into the hook's local state.
export default function BranchSelect({ connection, onChange }) {
  const [branches, setBranches] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const current = connection.default_branch || 'main';

  const loadBranches = async () => {
    if (branches || loading) return;
    setLoading(true);
    try {
      const res = await pulseApi.gitConnectionBranches(connection.id);
      setBranches(res?.branches || []);
    } catch (error) {
      toast.error(error.message || 'Failed to load branches');
      setBranches([]);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = async (branch) => {
    setQuery('');
    if (!branch || branch === current) return;
    setSaving(true);
    try {
      await pulseApi.updateGitConnection(connection.id, { default_branch: branch });
      onChange?.(connection.id, branch);
      toast.success(`Base branch set to ${branch}`);
    } catch (error) {
      toast.error(error.message || 'Failed to update base branch');
    } finally {
      setSaving(false);
    }
  };

  const options =
    branches && branches.length ? Array.from(new Set([current, ...branches])) : [current];
  const needle = query.trim().toLowerCase();
  const filtered = needle ? options.filter((b) => b.toLowerCase().includes(needle)) : options;

  return (
    <Select value={current} onValueChange={handleChange} disabled={saving}>
      <SelectTrigger
        onClick={loadBranches}
        title="Base branch — auto-saves on change"
        className="h-6 w-auto justify-start gap-1 rounded border-border/60 bg-transparent px-1.5 py-0 text-xs font-normal text-muted-foreground shadow-none hover:bg-muted hover:text-foreground"
      >
        <GitBranch className="h-3 w-3" />
        <span className="max-w-[160px] truncate">{saving ? 'Saving…' : current}</span>
        {loading ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <ChevronDown className="h-3 w-3 opacity-50" />
        )}
      </SelectTrigger>
      <SelectContent className="w-80 p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="sticky top-0 z-10 border-b bg-popover p-1.5">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="Search branches…"
              className="h-7 w-full rounded border border-input bg-background pl-7 pr-2 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>
        </div>
        {loading ? (
          <div className="px-3 py-2 text-xs text-muted-foreground">Loading branches…</div>
        ) : filtered.length ? (
          filtered.map((branch) => (
            <SelectItem key={branch} value={branch}>
              {branch}
            </SelectItem>
          ))
        ) : (
          <div className="px-3 py-2 text-xs text-muted-foreground">No branches match.</div>
        )}
      </SelectContent>
    </Select>
  );
}
