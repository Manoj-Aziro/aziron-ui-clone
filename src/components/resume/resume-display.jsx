import { useCallback, useState } from 'react';
import PropTypes from 'prop-types';
import { Download, Edit2, Mail, Phone, MapPin, Linkedin, Github, Globe } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function ResumeDisplay({ data, onEdit, onDownload, isEditable }) {
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = useCallback(async () => {
    if (!onDownload) return;

    setIsDownloading(true);
    try {
      await onDownload(data);
    } finally {
      setIsDownloading(false);
    }
  }, [data, onDownload]);

  const handleEditSection = useCallback(
    (section, field, currentValue) => {
      if (!onEdit || !isEditable) return;

      const newValue = prompt(`Edit ${field}:`, currentValue);
      if (newValue !== null && newValue !== currentValue) {
        onEdit(section, field, newValue);
      }
    },
    [onEdit, isEditable]
  );

  const renderContactItem = (Icon, value, href) => {
    if (!value) return null;

    const content = (
      <>
        <Icon className="h-3 w-3" />
        <span className="text-xs">{value}</span>
      </>
    );

    if (href) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 text-primary hover:underline"
        >
          {content}
        </a>
      );
    }

    return <div className="flex items-center gap-1.5">{content}</div>;
  };

  return (
    <div className="relative w-full max-w-4xl rounded-lg border border-border bg-background p-8 shadow-sm">
      {/* Actions Bar */}
      <div className="absolute right-4 top-4 flex gap-2">
        {onDownload && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownload}
            disabled={isDownloading}
            className="gap-2"
          >
            <Download className="h-4 w-4" />
            {isDownloading ? 'Downloading...' : 'Download PDF'}
          </Button>
        )}
      </div>

      {/* Header Section */}
      <div className="mb-6 border-b border-border pb-6">
        <div className="group relative">
          <h1
            className={cn(
              'text-3xl font-bold text-foreground',
              isEditable && 'cursor-pointer hover:text-primary'
            )}
            onClick={() => isEditable && handleEditSection('personal', 'name', data.personal?.name)}
          >
            {data.personal?.name || 'Your Name'}
            {isEditable && (
              <Edit2 className="ml-2 inline-block h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100" />
            )}
          </h1>
        </div>

        <p
          className={cn(
            'mt-2 text-lg text-muted-foreground',
            isEditable && 'cursor-pointer hover:text-primary'
          )}
          onClick={() => isEditable && handleEditSection('personal', 'title', data.personal?.title)}
        >
          {data.personal?.title || 'Professional Title'}
        </p>

        {/* Contact Information */}
        <div className="mt-4 flex flex-wrap gap-4 text-sm text-muted-foreground">
          {renderContactItem(Mail, data.personal?.email, `mailto:${data.personal?.email}`)}
          {renderContactItem(Phone, data.personal?.phone, `tel:${data.personal?.phone}`)}
          {renderContactItem(MapPin, data.personal?.location)}
          {renderContactItem(Linkedin, data.personal?.linkedin, data.personal?.linkedin)}
          {renderContactItem(Github, data.personal?.github, data.personal?.github)}
          {renderContactItem(Globe, data.personal?.website, data.personal?.website)}
        </div>
      </div>

      {/* Summary Section */}
      {data.summary && (
        <div className="mb-6">
          <h2 className="mb-3 text-xl font-semibold text-foreground">Professional Summary</h2>
          <p
            className={cn(
              'text-sm leading-relaxed text-foreground',
              isEditable && 'cursor-pointer rounded p-2 hover:bg-muted'
            )}
            onClick={() => isEditable && handleEditSection('summary', 'text', data.summary)}
          >
            {data.summary}
          </p>
        </div>
      )}

      {/* Experience Section */}
      {data.experience && data.experience.length > 0 && (
        <div className="mb-6">
          <h2 className="mb-3 text-xl font-semibold text-foreground">Work Experience</h2>
          <div className="space-y-4">
            {data.experience.map((exp, index) => (
              <div key={index} className="relative rounded-lg border-l-2 border-primary pl-4">
                <h3 className="font-semibold text-foreground">{exp.position}</h3>
                <p className="text-sm font-medium text-primary">{exp.company}</p>
                <p className="text-xs text-muted-foreground">
                  {exp.startDate} - {exp.endDate || 'Present'}
                  {exp.location && ` · ${exp.location}`}
                </p>
                {exp.description && (
                  <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-foreground">
                    {Array.isArray(exp.description) ? (
                      exp.description.map((item, i) => <li key={i}>{item}</li>)
                    ) : (
                      <li>{exp.description}</li>
                    )}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Education Section */}
      {data.education && data.education.length > 0 && (
        <div className="mb-6">
          <h2 className="mb-3 text-xl font-semibold text-foreground">Education</h2>
          <div className="space-y-4">
            {data.education.map((edu, index) => (
              <div key={index} className="relative">
                <h3 className="font-semibold text-foreground">{edu.degree}</h3>
                <p className="text-sm font-medium text-primary">{edu.institution}</p>
                <p className="text-xs text-muted-foreground">
                  {edu.startDate} - {edu.endDate || 'Present'}
                  {edu.gpa && ` · GPA: ${edu.gpa}`}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Skills Section */}
      {data.skills && data.skills.length > 0 && (
        <div className="mb-6">
          <h2 className="mb-3 text-xl font-semibold text-foreground">Skills</h2>
          <div className="flex flex-wrap gap-2">
            {data.skills.map((skill, index) => (
              <span
                key={index}
                className="rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary"
              >
                {typeof skill === 'string' ? skill : skill.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Certifications Section */}
      {data.certifications && data.certifications.length > 0 && (
        <div className="mb-6">
          <h2 className="mb-3 text-xl font-semibold text-foreground">Certifications</h2>
          <ul className="space-y-2">
            {data.certifications.map((cert, index) => (
              <li key={index} className="text-sm text-foreground">
                <span className="font-medium">{cert.name}</span>
                {cert.issuer && <span className="text-muted-foreground"> · {cert.issuer}</span>}
                {cert.date && <span className="text-muted-foreground"> · {cert.date}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Projects Section */}
      {data.projects && data.projects.length > 0 && (
        <div className="mb-6">
          <h2 className="mb-3 text-xl font-semibold text-foreground">Projects</h2>
          <div className="space-y-4">
            {data.projects.map((project, index) => (
              <div key={index} className="relative">
                <h3 className="font-semibold text-foreground">{project.name}</h3>
                {project.description && (
                  <p className="mt-1 text-sm text-foreground">{project.description}</p>
                )}
                {project.technologies && project.technologies.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {project.technologies.map((tech, i) => (
                      <span
                        key={i}
                        className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

ResumeDisplay.propTypes = {
  data: PropTypes.shape({
    personal: PropTypes.shape({
      name: PropTypes.string,
      title: PropTypes.string,
      email: PropTypes.string,
      phone: PropTypes.string,
      location: PropTypes.string,
      linkedin: PropTypes.string,
      github: PropTypes.string,
      website: PropTypes.string,
    }),
    summary: PropTypes.string,
    experience: PropTypes.arrayOf(
      PropTypes.shape({
        position: PropTypes.string,
        company: PropTypes.string,
        location: PropTypes.string,
        startDate: PropTypes.string,
        endDate: PropTypes.string,
        description: PropTypes.oneOfType([PropTypes.string, PropTypes.arrayOf(PropTypes.string)]),
      })
    ),
    education: PropTypes.arrayOf(
      PropTypes.shape({
        degree: PropTypes.string,
        institution: PropTypes.string,
        startDate: PropTypes.string,
        endDate: PropTypes.string,
        gpa: PropTypes.string,
      })
    ),
    skills: PropTypes.arrayOf(
      PropTypes.oneOfType([PropTypes.string, PropTypes.shape({ name: PropTypes.string })])
    ),
    certifications: PropTypes.arrayOf(
      PropTypes.shape({
        name: PropTypes.string,
        issuer: PropTypes.string,
        date: PropTypes.string,
      })
    ),
    projects: PropTypes.arrayOf(
      PropTypes.shape({
        name: PropTypes.string,
        description: PropTypes.string,
        technologies: PropTypes.arrayOf(PropTypes.string),
      })
    ),
  }).isRequired,
  onEdit: PropTypes.func,
  onDownload: PropTypes.func,
  isEditable: PropTypes.bool,
};

ResumeDisplay.defaultProps = {
  onEdit: null,
  onDownload: null,
  isEditable: false,
};

export default ResumeDisplay;
