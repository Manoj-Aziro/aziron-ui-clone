import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FileTypeThumbnail } from '../FileTypeThumbnail';
import FileTypeThumbnailDefault from '../FileTypeThumbnail';

describe('FileTypeThumbnail', () => {
  it('renders a known extension label from a mapped ext (pdf)', () => {
    render(<FileTypeThumbnail file={{ name: 'report.pdf' }} />);
    expect(screen.getByText('PDF')).toBeInTheDocument();
  });

  it('uses the explicit extension field when provided', () => {
    render(<FileTypeThumbnail file={{ name: 'no-ext-name', extension: 'DOCX' }} />);
    expect(screen.getByText('DOC')).toBeInTheDocument();
  });

  it('derives extension from a name with a query string suffix', () => {
    render(<FileTypeThumbnail file={{ name: 'image.png?v=2' }} />);
    expect(screen.getByText('PNG')).toBeInTheDocument();
  });

  it('falls back to an uppercased slice for unknown extensions', () => {
    render(<FileTypeThumbnail file={{ name: 'archive.zipper' }} />);
    expect(screen.getByText('ZIPP')).toBeInTheDocument();
  });

  it('renders FILE for a file with no name and no extension', () => {
    render(<FileTypeThumbnail file={{}} />);
    expect(screen.getByText('FILE')).toBeInTheDocument();
  });

  it('renders FILE when file is null/undefined', () => {
    render(<FileTypeThumbnail file={null} />);
    expect(screen.getByText('FILE')).toBeInTheDocument();
  });

  it('applies a custom className', () => {
    const { container } = render(
      <FileTypeThumbnail file={{ name: 'a.csv' }} className="custom-thumb" />
    );
    expect(container.querySelector('.custom-thumb')).toBeTruthy();
    expect(screen.getByText('CSV')).toBeInTheDocument();
  });

  it('exports a default that equals the named export', () => {
    expect(FileTypeThumbnailDefault).toBe(FileTypeThumbnail);
  });
});
