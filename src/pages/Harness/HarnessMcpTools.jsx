import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';
import { ShieldCheck, Wrench } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { harnessApi } from '@/services/harnessApiService';
import {
  FirstPartyBadge,
  HarnessEmpty,
  HarnessError,
  HarnessLoading,
  PinnedHashChip,
  StatCard,
  ToolStatusChip,
} from '@/pages/Harness/HarnessShared';
import {
  asList,
  formatCount,
  formatDateTime,
  formatUsdAdaptive,
  getApiErrorMessage,
} from '@/pages/Harness/harnessFormat';

const EMPTY_TOOL_FORM = { name: '', server: '', scope: '', detail: '' };

// GET /mcp/tools wraps the catalog in { tools: [...] }; stay tolerant of a bare
// array or a {data:[]} envelope too.
const toToolList = (payload) => (Array.isArray(payload?.tools) ? payload.tools : asList(payload));

function RegisterToolDialog({ onClose, onCreated }) {
  const [form, setForm] = useState(EMPTY_TOOL_FORM);
  const [loading, setLoading] = useState(false);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast.error('Tool name is required');
      return;
    }
    if (!form.server.trim()) {
      toast.error('Server is required');
      return;
    }
    setLoading(true);
    try {
      await harnessApi.createTool({
        name: form.name.trim(),
        server: form.server.trim(),
        scope: form.scope.trim() || undefined,
        detail: form.detail.trim() || undefined,
      });
      toast.success(`Tool "${form.name.trim()}" registered — pending review`);
      onCreated();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to register the tool'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open onOpenChange={loading ? undefined : onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Register MCP tool</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <p className="text-xs text-muted-foreground">
            New tools land in <span className="font-medium text-foreground">pending</span> and are
            denied until an operator activates them. First-party status is reserved for the seeded
            Aziron Atlas tools.
          </p>
          <div className="flex gap-3">
            <div className="flex-1">
              <Label htmlFor="tool-name">Name *</Label>
              <Input
                id="tool-name"
                value={form.name}
                onChange={set('name')}
                placeholder="e.g. snowflake"
                className="mt-1 font-mono"
              />
            </div>
            <div className="flex-1">
              <Label htmlFor="tool-server">Server *</Label>
              <Input
                id="tool-server"
                value={form.server}
                onChange={set('server')}
                placeholder="e.g. aziron-mcp"
                className="mt-1"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="tool-scope">Scope</Label>
            <Input
              id="tool-scope"
              value={form.scope}
              onChange={set('scope')}
              placeholder="optional — e.g. database, devops, observability"
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="tool-detail">Detail</Label>
            <textarea
              id="tool-detail"
              value={form.detail}
              onChange={set('detail')}
              placeholder="optional — what this tool does"
              rows={2}
              className="mt-1 block w-full rounded border border-input bg-background px-3 py-1.5 text-sm"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={loading}>
            {loading ? 'Registering…' : 'Register tool'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

RegisterToolDialog.propTypes = {
  onClose: PropTypes.func,
  onCreated: PropTypes.func,
};

export default function HarnessMcpTools() {
  const [tools, setTools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showRegister, setShowRegister] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const payload = await harnessApi.tools();
      setTools(toToolList(payload));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load the MCP tool catalog.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Sumstrip rollups — all derived from the real catalog, never a fixed headline.
  const serverCount = new Set(tools.map((t) => t.server).filter(Boolean)).size;
  const firstPartyCount = tools.filter((t) => t.first_party).length;
  const totalCalls = tools.reduce((acc, t) => acc + (Number(t.calls_24h) || 0), 0);
  const totalCost = tools.reduce((acc, t) => acc + (Number(t.cost_24h_usd) || 0), 0);
  const pendingCount = tools.filter((t) => t.status === 'pending').length;
  const suspendedCount = tools.filter((t) => t.status === 'suspended').length;

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Wrench className="h-5 w-5 text-muted-foreground" />
          <h1 className="text-xl font-semibold">MCP tools</h1>
        </div>
        <Button size="sm" onClick={() => setShowRegister(true)}>
          + Register tool
        </Button>
      </div>

      <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5 flex-none" />
        org-scoped catalog · allowlists per key — deny wins · write tools require approval
      </p>

      {!loading && !error && tools.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            value={formatCount(tools.length)}
            label={`tools · ${formatCount(serverCount)} ${
              serverCount === 1 ? 'server' : 'servers'
            } · ${formatCount(firstPartyCount)} first-party`}
          />
          <StatCard value={formatCount(totalCalls)} label="tool calls · 24h · all ledgered" />
          <StatCard value={formatUsdAdaptive(totalCost)} label="cost attributed · 24h" />
          <StatCard
            value={formatCount(pendingCount)}
            accent={pendingCount > 0 ? 'default' : 'muted'}
            label={
              suspendedCount > 0
                ? `awaiting approval · ${formatCount(suspendedCount)} suspended`
                : 'awaiting approval'
            }
          />
        </div>
      )}

      {loading && <HarnessLoading />}
      {!loading && error && <HarnessError message={error} onRetry={load} />}
      {!loading && !error && tools.length === 0 && (
        <HarnessEmpty message="No tools registered yet." />
      )}

      {!loading && !error && tools.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr className="border-b text-left text-muted-foreground">
                <th className="px-4 py-3">Tool</th>
                <th className="px-4 py-3">Server</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3 text-right">Calls · 24h</th>
                <th className="px-4 py-3 text-right">Cost · 24h</th>
                <th className="px-4 py-3">Last used</th>
                <th className="px-4 py-3">Pinned hash</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {tools.map((tool) => (
                <tr key={tool.id} className="border-b last:border-0 align-top hover:bg-muted/40">
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs font-medium">{tool.name}</div>
                    {tool.detail && (
                      <div className="mt-0.5 max-w-md text-xs text-muted-foreground">
                        {tool.detail}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      {tool.server || '—'}
                      {tool.first_party && <FirstPartyBadge />}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{tool.scope || '—'}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {formatCount(tool.calls_24h)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {formatUsdAdaptive(tool.cost_24h_usd)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                    {formatDateTime(tool.last_used_at)}
                  </td>
                  <td className="px-4 py-3">
                    <PinnedHashChip hash={tool.pinned_hash} drift={tool.status === 'suspended'} />
                  </td>
                  <td className="px-4 py-3">
                    <ToolStatusChip status={tool.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showRegister && (
        <RegisterToolDialog
          onClose={() => setShowRegister(false)}
          onCreated={() => {
            setShowRegister(false);
            load();
          }}
        />
      )}
    </div>
  );
}
