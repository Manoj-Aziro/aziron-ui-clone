import { useCallback, useEffect, useRef, useState } from 'react';
import { FileDown, RefreshCw, UploadCloud, Users } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';

import interviewApiClient from '@/lib/interviewApiClient';
import { API_ENDPOINTS } from '@/constants';
import {
  ActionButton,
  DetailShell,
  EmptyDetail,
  InfoGrid,
  JsonBlock,
  LoadingDetail,
  PillList,
  TextBlock,
  safeArray,
} from './detailHelpers';
import { apiErrorMessage } from './interviewErrors';
import { downloadCandidateCV, hasMNHCV } from './cvDownload';

function CandidateDetail() {
  const { id } = useParams();
  const [candidate, setCandidate] = useState(null);
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState('');
  const fileInputRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [candidateRes, claimsRes] = await Promise.allSettled([
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATE(id)),
        interviewApiClient.get(API_ENDPOINTS.INTERVIEW.CANDIDATE_CLAIMS(id)),
      ]);
      if (candidateRes.status !== 'fulfilled') throw candidateRes.reason;
      setCandidate(candidateRes.value.data);
      setClaims(
        claimsRes.status === 'fulfilled'
          ? safeArray(
              claimsRes.value.data?.claims || claimsRes.value.data?.data || claimsRes.value.data
            )
          : []
      );
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load candidate'));
      setCandidate(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const uploadCV = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    setActioning('upload');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.CANDIDATE_CV_UPLOAD(id), formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('CV uploaded and extracted');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to upload CV'));
    } finally {
      setActioning('');
    }
  };

  const extract = async () => {
    setActioning('extract');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.CANDIDATE_EXTRACT(id));
      toast.success('CV extraction refreshed');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to extract CV'));
    } finally {
      setActioning('');
    }
  };

  const downloadCV = async () => {
    setActioning('download');
    try {
      await downloadCandidateCV(candidate);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to download CV from MyNextHire'));
    } finally {
      setActioning('');
    }
  };

  if (loading) return <LoadingDetail />;
  if (!candidate) return <EmptyDetail title="Candidate not found" />;

  return (
    <DetailShell
      backTo="/interview/candidates"
      backLabel="Candidates"
      title={candidate.name || 'Candidate'}
      subtitle={candidate.email}
      icon={Users}
      actions={
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.pdf,.doc,.docx,.rtf"
            className="hidden"
            onChange={uploadCV}
          />
          {hasMNHCV(candidate) && (
            <ActionButton
              variant="outline"
              loading={actioning === 'download'}
              icon={FileDown}
              onClick={downloadCV}
            >
              Download CV
            </ActionButton>
          )}
          <ActionButton
            variant="outline"
            loading={actioning === 'upload'}
            icon={UploadCloud}
            onClick={() => fileInputRef.current?.click()}
          >
            Upload CV
          </ActionButton>
          <ActionButton loading={actioning === 'extract'} icon={RefreshCw} onClick={extract}>
            Extract
          </ActionButton>
        </>
      }
    >
      <InfoGrid
        items={[
          { label: 'Email', value: candidate.email },
          { label: 'Phone', value: candidate.phone },
          { label: 'Location', value: candidate.location },
          { label: 'Status', value: candidate.status },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <PillList title="Skills" items={candidate.skills} />
        <PillList title="Certifications" items={candidate.certifications} />
        <PillList title="Education" items={candidate.education} />
        <PillList
          title="Extracted Claims"
          items={claims.length ? claims : candidate.experience_claims}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <TextBlock
          title="CV Text"
          description={candidate.cv_file_name || candidate.resume_url}
          value={candidate.cv_text || candidate.resume_text}
        />
        <JsonBlock title="Structured CV" value={candidate.structured_cv} />
      </div>

      <TextBlock
        title="Claim Review"
        description="Claims are the interview validation inventory for this candidate."
        value={safeArray(claims.length ? claims : candidate.experience_claims)
          .map((claim, index) => `${index + 1}. ${claim}`)
          .join('\n')}
        empty="No extracted claims yet. Upload or extract the CV first."
      />
    </DetailShell>
  );
}

export default CandidateDetail;
