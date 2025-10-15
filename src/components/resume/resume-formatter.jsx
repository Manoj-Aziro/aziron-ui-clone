import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { ArrowLeft } from 'lucide-react';

import { Button } from '@/components/ui/button';

import ResumeUploadCard from './resume-upload-card';
import ResumeActionCard from './resume-action-card';
import ResumePreviewModal from './resume-preview-modal';
import { downloadResumePDF } from './resume-download-handler';

function ResumeFormatter({ onProcessResume, onUpdateResume, onDownloadResume, messageId, initialStage, initialData }) {
  const [stage, setStage] = useState(initialStage || 'upload'); // 'upload' | 'display'
  const [resumeData, setResumeData] = useState(initialData || null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [fileInfo, setFileInfo] = useState({ fileName: '', fileSize: 0 });
  const [showPreview, setShowPreview] = useState(false);
  const [isDownloadingPDF, setIsDownloadingPDF] = useState(false);

  useEffect(() => {
    if (initialStage) {
      setStage(initialStage);
    }
  }, [initialStage]);

  useEffect(() => {
    if (initialData) {
      setResumeData(initialData);
    }
  }, [initialData]);

  const handleUpload = useCallback(
    async (file) => {
      if (!onProcessResume) return;

      // store file info for action card
      setFileInfo({ fileName: file.name, fileSize: file.size || 0 });

      setIsProcessing(true);
      setLoadingMessage('Uploading resume...');

      try {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('messageId', messageId);

        // Pass progress callback to surface messages from mock service
        const result = await onProcessResume(formData, (progress) => {
          if (progress?.message) setLoadingMessage(progress.message);
          if (progress?.stage === 'complete' || progress?.progress === 100) {
            setIsProcessing(false);
          } else {
            setIsProcessing(true);
          }
        });

        if (result && result.data) {
          setResumeData(result.data);
          // show adaptive action card instead of directly rendering full resume
          setStage('display');
        }
      } catch (error) {
        console.error('Failed to process resume:', error);
        alert('Failed to process resume. Please try again.');
        setIsProcessing(false);
        setLoadingMessage('');
      }
    },
    [onProcessResume, messageId]
  );

  const handleEdit = useCallback(
    async (section, field, value) => {
      if (!onUpdateResume || !resumeData) return;

      setIsProcessing(true);
      try {
        const updatedData = {
          ...resumeData,
          [section]: {
            ...resumeData[section],
            [field]: value,
          },
        };

        const result = await onUpdateResume({
          messageId,
          data: updatedData,
          changes: { section, field, value },
        });

        if (result && result.data) {
          setResumeData(result.data);
        }
      } catch (error) {
        console.error('Failed to update resume:', error);
        alert('Failed to update resume. Please try again.');
      } finally {
        setIsProcessing(false);
      }
    },
    [onUpdateResume, resumeData, messageId]
  );

  const handleDownload = useCallback(
    async (data) => {
      if (!onDownloadResume) return;

      try {
        // use existing download handler to generate PDF
        setIsDownloadingPDF(true);
        try {
          await downloadResumePDF(data);
        } finally {
          setIsDownloadingPDF(false);
        }
      } catch (error) {
        console.error('Failed to download resume:', error);
        alert('Failed to download resume. Please try again.');
      }
    },
    [onDownloadResume, messageId]
  );

  const handleBack = useCallback(() => {
    setStage('upload');
    setResumeData(null);
  }, []);

  return (
    <div className="w-full">
      {stage === 'upload' ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <h3 className="text-lg font-semibold text-foreground">Resume Formatter</h3>
            <p className="text-sm text-muted-foreground">
              Upload your resume in PDF, DOC, DOCX, RTF, HTML, or TXT format. Our AI will extract
              the information and format it into a professional template.
            </p>
          </div>
          <ResumeUploadCard onUpload={handleUpload} isProcessing={isProcessing} />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={handleBack}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Upload New Resume
            </Button>
          </div>

          {/* Show adaptive action card with file info and actions */}
          <ResumeActionCard
            fileName={fileInfo.fileName}
            fileSize={fileInfo.fileSize}
            isProcessing={isProcessing}
            loadingMessage={loadingMessage}
            onDownload={handleDownload}
            onPreview={() => setShowPreview(true)}
            resumeData={resumeData}
          />

          {/* Preview modal */}
          {showPreview && resumeData ? (
            <ResumePreviewModal
              resumeData={resumeData}
              onClose={() => setShowPreview(false)}
              onDownload={async () => await handleDownload(resumeData)}
              isDownloading={isDownloadingPDF}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}

ResumeFormatter.propTypes = {
  onProcessResume: PropTypes.func.isRequired,
  onUpdateResume: PropTypes.func,
  onDownloadResume: PropTypes.func,
  messageId: PropTypes.string,
  initialStage: PropTypes.oneOf(['upload', 'display']),
  initialData: PropTypes.object,
};

ResumeFormatter.defaultProps = {
  onUpdateResume: null,
  onDownloadResume: null,
  messageId: '',
  initialStage: 'upload',
  initialData: null,
};

export default ResumeFormatter;
