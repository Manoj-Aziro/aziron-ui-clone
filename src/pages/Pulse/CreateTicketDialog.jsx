import { useState } from 'react';
import { toast } from 'sonner';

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
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { pulseApi } from '@/services/pulseApiService';

// Cloud LLMs only (OpenAI / Anthropic / xAI), routed through the Aziron LLM proxy.
const CLOUD_MODELS = ['claude-sonnet-4-6', 'claude-opus-4-1', 'gpt-5.4', 'gpt-4.1', 'grok-4'];

const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const TYPES = ['bug', 'incident', 'task'];

export default function CreateTicketDialog({ open, onOpenChange, connections = [], onCreated }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [connId, setConnId] = useState('');
  const [model, setModel] = useState('');
  const [priority, setPriority] = useState('');
  const [issueType, setIssueType] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!title.trim()) {
      toast.error('Title is required');
      return;
    }
    setSaving(true);
    try {
      const conn = connections.find((c) => c.id === connId);
      await pulseApi.createTicket({
        title: title.trim(),
        body: body.trim() || undefined,
        git_connection_id: conn?.id,
        repo_full_name: conn?.repo_full_name,
        repo_url: conn?.repo_url,
        priority: priority || undefined,
        issue_type: issueType || undefined,
        llm_model: model || undefined,
      });
      toast.success('Ticket created');
      setTitle('');
      setBody('');
      setConnId('');
      setModel('');
      setPriority('');
      setIssueType('');
      onCreated?.();
    } catch (error) {
      toast.error(error.message || 'Failed to create ticket');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New ticket</DialogTitle>
          <DialogDescription>
            Bind a repo so the autonomous agent has the context to fix it.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
            autoFocus
          />
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Describe the bug / incident — this becomes the agent's task."
            rows={5}
          />
          <Select value={connId} onValueChange={setConnId}>
            <SelectTrigger>
              <SelectValue placeholder="Repository (required to launch a fix)" />
            </SelectTrigger>
            <SelectContent>
              {connections.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.repo_full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="grid grid-cols-3 gap-2">
            <Select value={priority} onValueChange={setPriority}>
              <SelectTrigger>
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                {PRIORITIES.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={issueType} onValueChange={setIssueType}>
              <SelectTrigger>
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                {TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={model} onValueChange={setModel}>
              <SelectTrigger>
                <SelectValue placeholder="Model" />
              </SelectTrigger>
              <SelectContent>
                {CLOUD_MODELS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating…' : 'Create ticket'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
