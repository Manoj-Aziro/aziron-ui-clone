import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { getLlmProviderHealth, getLlmCooldownStatus } from '@/services/llmProvidersService';
import { errMsg, fmtTime, countdown, isRealTime } from './utils';

const stateVariant = (s) =>
  s === 'open' ? 'destructive' : s === 'half-open' ? 'secondary' : 'success';

// Screen G — read-only status dashboard: per-provider circuit-breaker state and
// per-key cooldown countdowns.
export default function StatusDashboard() {
  const [breakers, setBreakers] = useState([]);
  const [cooldowns, setCooldowns] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [h, c] = await Promise.all([getLlmProviderHealth(), getLlmCooldownStatus()]);
      setBreakers(Array.isArray(h.data) ? h.data : []);
      // cooldown-status is a map keyed by keyId → ISO timestamp.
      const cd = c.data && typeof c.data === 'object' ? c.data : {};
      setCooldowns(Object.entries(cd).map(([keyId, until]) => ({ keyId, until })));
    } catch (err) {
      toast.error(errMsg(err, 'Failed to load status'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          Live circuit-breaker state (global per provider) and key cooldowns. In-memory; resets on
          restart.
        </p>
        <Button size="sm" variant="outline" onClick={load}>
          <RefreshCw className="h-4 w-4 mr-1" /> Refresh
        </Button>
      </div>

      <div className="space-y-2">
        <h4 className="text-sm font-medium">Circuit breakers</h4>
        <div className="rounded-md border border-border/60">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Provider</TableHead>
                <TableHead className="text-center">State</TableHead>
                <TableHead className="text-center">Failures</TableHead>
                <TableHead>Reopen at</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-5">
                    Loading…
                  </TableCell>
                </TableRow>
              )}
              {!loading && breakers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-5">
                    All breakers closed (no tracked failures).
                  </TableCell>
                </TableRow>
              )}
              {!loading &&
                breakers.map((b) => (
                  <TableRow key={b.provider}>
                    <TableCell className="font-medium">{b.provider}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant={stateVariant(b.state)}>{b.state}</Badge>
                    </TableCell>
                    <TableCell className="text-center">{b.failures}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {/* A closed breaker has no reopen time; also guard against a
                          zero/year-0001 timestamp from an older backend. */}
                      {b.state !== 'closed' && isRealTime(b.reopen_at)
                        ? `${fmtTime(b.reopen_at)} (${countdown(b.reopen_at) || 'soon'})`
                        : '—'}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="space-y-2">
        <h4 className="text-sm font-medium">Key cooldowns</h4>
        <div className="rounded-md border border-border/60">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Key ID</TableHead>
                <TableHead>Until</TableHead>
                <TableHead className="text-center">Clears</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!loading && cooldowns.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-muted-foreground py-5">
                    No keys in cooldown.
                  </TableCell>
                </TableRow>
              )}
              {cooldowns.map((c) => (
                <TableRow key={c.keyId}>
                  <TableCell className="font-mono text-xs">{c.keyId}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {fmtTime(c.until)}
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant="secondary">{countdown(c.until) || 'soon'}</Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
