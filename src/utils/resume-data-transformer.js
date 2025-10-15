/**
 * Resume Data Transformer
 * Transforms resume data between different formats
 * - Our internal format (from ResumeDisplay)
 * - ResumePage format (for preview)
 * - ResumePDF format (for PDF generation)
 */

/**
 * Transform our internal format to ResumePage/ResumePDF format
 * @param {Object} data - Resume data in our internal format
 * @returns {Object} - Resume data in ResumePage/PDF format
 */
export const transformToResumePageFormat = (data) => {
  if (!data) return null;

  // Transform personal info
  const personalInfo = {
    name: data.personal?.name?.toUpperCase() || 'JOHN DOE',
    email: data.personal?.email || '',
    phone: data.personal?.phone || '',
    linkedin: data.personal?.linkedin || '',
  };

  // Transform skills to grouped format
  const technicalSkills = {};
  if (data.skills && Array.isArray(data.skills)) {
    // Group skills by category (simplified - just putting all in one category)
    const skillsList = data.skills
      .map((skill) => (typeof skill === 'string' ? skill : skill.name))
      .join(', ');
    technicalSkills['Technical Skills'] = skillsList;
  }

  // Transform work experience
  const workExperience = [];
  if (data.experience && Array.isArray(data.experience)) {
    workExperience.push(
      ...data.experience.map((exp) => {
        const duration = `${exp.startDate || ''} - ${exp.endDate || 'Present'}`.trim();
        const responsibilities = Array.isArray(exp.description)
          ? exp.description
          : [exp.description || ''];

        return {
          company: exp.company || '',
          position: exp.position || '',
          duration,
          location: exp.location,
          responsibilities,
        };
      })
    );
  }

  // Transform education
  const education = [];
  if (data.education && Array.isArray(data.education)) {
    education.push(
      ...data.education.map((edu) => {
        const details = [];
        if (edu.gpa) details.push(`GPA: ${edu.gpa}`);

        return {
          degree: edu.degree || '',
          institution: edu.institution || '',
          year: edu.endDate || edu.startDate || '',
          details: details.join(' | '),
        };
      })
    );
  }

  return {
    personal_info: personalInfo,
    professional_summary: data.summary || '',
    technical_skills: technicalSkills,
    work_experience: workExperience,
    education,
  };
};

/**
 * Format file size in human-readable format
 * @param {number} bytes - File size in bytes
 * @returns {string} - Formatted file size
 */
export const formatFileSize = (bytes) => {
  if (!bytes) return '0KB';
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)}KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)}MB`;
};

/**
 * Get file extension from filename
 * @param {string} fileName - File name
 * @returns {string} - File extension
 */
export const getFileExtension = (fileName) => {
  if (!fileName) return '';
  const parts = fileName.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';
};

/**
 * Generate resume filename for download
 * @param {Object} data - Resume data
 * @returns {string} - Generated filename
 */
export const generateResumeFileName = (data) => {
  const name = data?.personal?.name || 'resume';
  const sanitized = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${sanitized}-formatted.pdf`;
};
