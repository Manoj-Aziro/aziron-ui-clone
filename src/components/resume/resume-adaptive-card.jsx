import { useCallback, useState } from 'react';
import PropTypes from 'prop-types';

import resumeService from '@/services/resumeService';

import ResumeFormatter from './resume-formatter';

/**
 * Adaptive card component for Resume Formatter tool
 * Renders when the backend indicates a resume tool is active
 */
function ResumeAdaptiveCard({ messageId, stage, data }) {
  const [isProcessing, setIsProcessing] = useState(false);

  // Accept an optional onProgress callback and forward it to the mock service
  const handleProcessResume = useCallback(
    async (formData, onProgress) => {
      setIsProcessing(true);
      try {
        const result = await resumeService.processResume(formData, onProgress);
        return result;
      } catch (error) {
        console.error('Failed to process resume:', error);
        throw error;
      } finally {
        setIsProcessing(false);
      }
    },
    []
  );

  const handleUpdateResume = useCallback(async (payload) => {
    try {
      const result = await resumeService.updateResume(payload);
      return result;
    } catch (error) {
      console.error('Failed to update resume:', error);
      throw error;
    }
  }, []);

  const handleDownloadResume = useCallback(async (payload) => {
    try {
      await resumeService.downloadResume(payload);
    } catch (error) {
      console.error('Failed to download resume:', error);
      throw error;
    }
  }, []);

  return (
    <div className="w-full">
      <ResumeFormatter
        messageId={messageId}
        onProcessResume={handleProcessResume}
        onUpdateResume={handleUpdateResume}
        onDownloadResume={handleDownloadResume}
        initialStage={stage}
        initialData={data}
      />
    </div>
  );
}

ResumeAdaptiveCard.propTypes = {
  messageId: PropTypes.string.isRequired,
  stage: PropTypes.oneOf(['upload', 'display']),
  data: PropTypes.object,
};

ResumeAdaptiveCard.defaultProps = {
  stage: 'upload',
  data: null,
};

export default ResumeAdaptiveCard;
