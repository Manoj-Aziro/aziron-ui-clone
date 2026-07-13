import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileDown, Plus, Search, Loader2, Users, UploadCloud } from 'lucide-react';
import PropTypes from 'prop-types';
import { toast } from 'sonner';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { apiErrorMessage } from './interviewErrors';
import { PaginationFooter, SortSelect, normalizePagedResponse, pageParams } from './listControls';
import { downloadCandidateCV, hasMNHCV } from './cvDownload';

const EMPTY_CANDIDATE_FORM = { name: '', email: '', phone: '', resume_url: '', skills: '' };
const CANDIDATE_SKELETON_ROWS = Array.from(
  { length: 5 },
  (_, index) => `candidate-skeleton-row-${index}`
);
const CANDIDATE_SKELETON_CELLS = Array.from(
  { length: 5 },
  (_, index) => `candidate-skeleton-cell-${index}`
);

function CVActionIcon({ candidate, busy }) {
  if (busy) {
    return <Loader2 className="mr-1 h-3 w-3 animate-spin" />;
  }
  if (hasMNHCV(candidate)) {
    return <FileDown className="mr-1 h-3 w-3" />;
  }
  return <UploadCloud className="mr-1 h-3 w-3" />;
}

function CandidateForm({ initial, onSave, onCancel, saving }) {
  const [form, setForm] = useState(initial || EMPTY_CANDIDATE_FORM);
  const set = (field, value) => setForm((f) => ({ ...f, [field]: value }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <Label>Full Name *</Label>
          <Input
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            placeholder="Jane Doe"
          />
        </div>
        <div className="space-y-1">
          <Label>Email *</Label>
          <Input
            type="email"
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            placeholder="jane@example.com"
          />
        </div>
        <div className="space-y-1">
          <Label>Phone</Label>
          <Input
            value={form.phone}
            onChange={(e) => set('phone', e.target.value)}
            placeholder="+91 9876543210"
          />
        </div>
        <div className="space-y-1">
          <Label>Resume URL</Label>
          <Input
            value={form.resume_url}
            onChange={(e) => set('resume_url', e.target.value)}
            placeholder="https://..."
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label>Skills (comma-separated)</Label>
        <Input
          value={form.skills}
          onChange={(e) => set('skills', e.target.value)}
          placeholder="Go, React, PostgreSQL"
        />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          onClick={() => onSave(form)}
          disabled={saving || !form.name.trim() || !form.email.trim()}
        >
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save
        </Button>
      </DialogFooter>
    </div>
  );
}

CVActionIcon.propTypes = {
  candidate: PropTypes.shape({
    external_source: PropTypes.string,
    resume_url: PropTypes.string,
  }).isRequired,
  busy: PropTypes.bool.isRequired,
};

CandidateForm.propTypes = {
  initial: PropTypes.shape({
    name: PropTypes.string,
    email: PropTypes.string,
    phone: PropTypes.string,
    resume_url: PropTypes.string,
    skills: PropTypes.oneOfType([PropTypes.string, PropTypes.arrayOf(PropTypes.string)]),
  }),
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  saving: PropTypes.bool.isRequired,
};

function Candidates() {
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, limit: 25 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const cvInputRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATES, {
        params: pageParams({ page, search, sortBy, sortDir }),
      });
      const parsed = normalizePagedResponse(res.data);
      setCandidates(parsed.rows);
      setMeta(parsed.meta);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load candidates'));
    } finally {
      setLoading(false);
    }
  }, [page, search, sortBy, sortDir]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditTarget(null);
    setDialogOpen(true);
  };
  const openEdit = (c) => {
    setEditTarget(c);
    setDialogOpen(true);
  };

  const handleSave = async (form) => {
    setSaving(true);
    try {
      const payload = {
        ...form,
        skills: form.skills
          ? form.skills
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      };
      if (editTarget) {
        await interviewApiClient.put(API_ENDPOINTS.INTERVIEW.CANDIDATE(editTarget.id), payload);
        toast.success('Candidate updated');
      } else {
        await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.CANDIDATES, payload);
        toast.success('Candidate created');
      }
      setDialogOpen(false);
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save candidate'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!globalThis.confirm('Delete this candidate?')) return;
    try {
      await interviewApiClient.delete(API_ENDPOINTS.INTERVIEW.CANDIDATE(id));
      toast.success('Deleted');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to delete'));
    }
  };

  const chooseCV = (candidateId) => {
    setUploadingId(candidateId);
    cvInputRef.current?.click();
  };

  const handleCVAction = async (candidate) => {
    if (!hasMNHCV(candidate)) {
      chooseCV(candidate.id);
      return;
    }
    setDownloadingId(candidate.id);
    try {
      await downloadCandidateCV(candidate);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to download CV from MyNextHire'));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCVUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !uploadingId) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      await interviewApiClient.post(
        API_ENDPOINTS.INTERVIEW.CANDIDATE_CV_UPLOAD(uploadingId),
        formData,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
        }
      );
      toast.success('CV uploaded and parsed');
      load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to upload CV'));
    } finally {
      setUploadingId(null);
    }
  };

  const formInitial = editTarget
    ? {
        ...editTarget,
        skills: Array.isArray(editTarget.skills)
          ? editTarget.skills.join(', ')
          : editTarget.skills || '',
      }
    : null;

  const tableContent = (() => {
    if (loading) {
      return CANDIDATE_SKELETON_ROWS.map((rowKey) => (
        <TableRow key={rowKey}>
          {CANDIDATE_SKELETON_CELLS.map((cellKey) => (
            <TableCell key={cellKey}>
              <Skeleton className="h-4 w-full" />
            </TableCell>
          ))}
        </TableRow>
      ));
    }

    if (candidates.length === 0) {
      return (
        <TableRow>
          <TableCell colSpan={5} className="text-center py-12 text-muted-foreground">
            No candidates found.
          </TableCell>
        </TableRow>
      );
    }

    return candidates.map((c) => {
      const cvBusy = uploadingId === c.id || downloadingId === c.id;

      return (
        <TableRow key={c.id} className="hover:bg-muted/40">
          <TableCell
            className="font-medium cursor-pointer"
            onClick={() => navigate(`/interview/candidates/${c.id}`)}
          >
            {c.name}
          </TableCell>
          <TableCell>{c.email}</TableCell>
          <TableCell>{c.phone || '—'}</TableCell>
          <TableCell>
            <span className="text-xs text-muted-foreground">
              {Array.isArray(c.skills) ? c.skills.slice(0, 3).join(', ') : c.skills || '—'}
              {Array.isArray(c.skills) && c.skills.length > 3 && ` +${c.skills.length - 3}`}
            </span>
          </TableCell>
          <TableCell className="text-right space-x-2">
            <Button size="sm" variant="ghost" onClick={() => handleCVAction(c)} disabled={cvBusy}>
              <CVActionIcon candidate={c} busy={cvBusy} />
              CV
            </Button>
            <Button size="sm" variant="ghost" onClick={() => openEdit(c)}>
              Edit
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => handleDelete(c.id)}
            >
              Delete
            </Button>
          </TableCell>
        </TableRow>
      );
    });
  })();

  return (
    <section className="space-y-6 px-4 py-6 lg:px-8 w-full max-w-[1920px] mx-auto">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-foreground flex items-center gap-2">
            <Users className="h-7 w-7" /> Candidates
          </h1>
          <p className="text-muted-foreground mt-1">Manage candidate profiles</p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> New Candidate
        </Button>
      </header>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
        </div>
        <SortSelect
          value={sortBy}
          onChange={(value) => {
            setPage(1);
            setSortBy(value);
          }}
          options={[
            { value: 'created_at', label: 'Newest' },
            { value: 'name', label: 'Name' },
            { value: 'email', label: 'Email' },
            { value: 'location', label: 'Location' },
          ]}
        />
        <SortSelect
          value={sortDir}
          onChange={(value) => {
            setPage(1);
            setSortDir(value);
          }}
          options={[
            { value: 'desc', label: 'Desc' },
            { value: 'asc', label: 'Asc' },
          ]}
        />
      </div>

      <div className="rounded-lg border bg-card shadow-sm">
        <input
          ref={cvInputRef}
          type="file"
          accept=".txt,.pdf,.doc,.docx"
          className="hidden"
          onChange={handleCVUpload}
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Skills</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>{tableContent}</TableBody>
        </Table>
        <PaginationFooter meta={meta} onPageChange={setPage} label="candidates" />
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editTarget ? 'Edit Candidate' : 'New Candidate'}</DialogTitle>
          </DialogHeader>
          <CandidateForm
            initial={formInitial}
            onSave={handleSave}
            onCancel={() => setDialogOpen(false)}
            saving={saving}
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default Candidates;
