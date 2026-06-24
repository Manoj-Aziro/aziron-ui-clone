import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FileTypeThumbnail } from '../FileTypeThumbnail';
import FileTypeThumbnailDefault from '../FileTypeThumbnail';

describe('FileTypeThumbnail', () => {
  it('renders an icon for a known extension (pdf)', () => {
    const { container } = render(<FileTypeThumbnail file={{ name: 'report.pdf' }} />);
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('uses the explicit extension field when provided', () => {
    const { container } = render(
      <FileTypeThumbnail file={{ name: 'no-ext-name', extension: 'DOCX' }} />
    );
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('derives extension from a name with a query string suffix', () => {
    const { container } = render(<FileTypeThumbnail file={{ name: 'image.png?v=2' }} />);
    expect(container.querySelector('svg')).toBeTruthy();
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

  it('applies a custom className to the icon span', () => {
    const { container } = render(
      <FileTypeThumbnail file={{ name: 'a.csv' }} className="custom-thumb" />
    );
    expect(container.querySelector('.custom-thumb')).toBeTruthy();
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('renders a thumbnail image when thumbnailContent is provided', () => {
    const file = {
      name: 'photo.jpg',
      thumbnailContent: 'base64encodeddata',
      thumbnailMime: 'image/jpeg',
    };
    const { container } = render(<FileTypeThumbnail file={file} />);
    const img = container.querySelector('img');
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('data:image/jpeg;base64,base64encodeddata');
  });

  it('defaults thumbnailMime to image/jpeg when not provided', () => {
    const file = { name: 'photo.jpg', thumbnailContent: 'abc123' };
    const { container } = render(<FileTypeThumbnail file={file} />);
    const img = container.querySelector('img');
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('data:image/jpeg;base64,abc123');
  });

  it('exports a default that equals the named export', () => {
    expect(FileTypeThumbnailDefault).toBe(FileTypeThumbnail);
  });
});
