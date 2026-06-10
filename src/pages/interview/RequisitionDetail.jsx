import { useCallback, useEffect, useRef, useState } from 'react';
import { Briefcase, RefreshCw, UploadCloud } from 'lucide-react';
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
} from './detailHelpers';
import { apiErrorMessage } from './interviewErrors';

function RequisitionDetail() {
  const { id } = useParams();
  const [requisition, setRequisition] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actioning, setActioning] = useState('');
  const fileInputRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await interviewApiClient.get(API_ENDPOINTS.INTERVIEW.REQUISITION(id));
      setRequisition(res.data);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load requisition'));
      setRequisition(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const uploadJD = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    setActioning('upload');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.REQUISITION_JD_UPLOAD(id), formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('JD uploaded and extracted');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to upload JD'));
    } finally {
      setActioning('');
    }
  };

  const extract = async () => {
    setActioning('extract');
    try {
      await interviewApiClient.post(API_ENDPOINTS.INTERVIEW.REQUISITION_EXTRACT(id));
      toast.success('JD extraction refreshed');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to extract JD'));
    } finally {
      setActioning('');
    }
  };

  if (loading) return <LoadingDetail />;
  if (!requisition) return <EmptyDetail title="Requisition not found" />;

  return (
    <DetailShell
      backTo="/interview/requisitions"
      backLabel="Requisitions"
      title={requisition.title || 'Requisition'}
      subtitle={`${requisition.department || 'No department'} · ${requisition.location || 'No location'}`}
      icon={Briefcase}
      actions={
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.pdf,.doc,.docx,.rtf"
            className="hidden"
            onChange={uploadJD}
          />
          <ActionButton
            variant="outline"
            loading={actioning === 'upload'}
            icon={UploadCloud}
            onClick={() => fileInputRef.current?.click()}
          >
            Upload JD
          </ActionButton>
          <ActionButton loading={actioning === 'extract'} icon={RefreshCw} onClick={extract}>
            Extract
          </ActionButton>
        </>
      }
    >
      <InfoGrid
        items={[
          { label: 'Status', value: requisition.status },
          { label: 'Work mode', value: requisition.work_mode },
          { label: 'Seniority', value: requisition.seniority },
          { label: 'Source', value: requisition.source },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <PillList title="Required Skills" items={requisition.required_skills} />
        <PillList title="Preferred Skills" items={requisition.preferred_skills} />
        <PillList title="Responsibilities" items={requisition.responsibilities} />
        <PillList title="Must-Have Criteria" items={requisition.must_have_criteria} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <TextBlock
          title="JD Text"
          description={requisition.jd_file_name}
          value={requisition.jd_text || requisition.description}
        />
        <JsonBlock title="Structured JD" value={requisition.structured_jd} />
      </div>
    </DetailShell>
  );
}

export default RequisitionDetail;
