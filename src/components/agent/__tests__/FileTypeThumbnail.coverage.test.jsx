import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import FileTypeThumbnail, {
  FileTypeThumbnail as NamedFileTypeThumbnail,
} from '@/components/agent/FileTypeThumbnail';

describe('FileTypeThumbnail', () => {
  it('exports the same component as default and named', () => {
    expect(FileTypeThumbnail).toBe(NamedFileTypeThumbnail);
  });

  it('renders the label and color class from the file.extension prop', () => {
    const { container } = render(
      <FileTypeThumbnail file={{ extension: 'pdf' }} />
    );
    const span = container.querySelector('span');
    expect(span).toBeTruthy();
    expect(span).toHaveTextContent('PDF');
    expect(span.className).toContain('bg-[#e53e3e]');
    expect(span.className).toContain('text-white');
    // aria-hidden so it is decorative
    expect(span).toHaveAttribute('aria-hidden');
  });

  it('lowercases an uppercase extension before lookup', () => {
    const { container } = render(
      <FileTypeThumbnail file={{ extension: 'PDF' }} />
    );
    expect(container.querySelector('span')).toHaveTextContent('PDF');
    expect(container.querySelector('span').className).toContain('bg-[#e53e3e]');
  });

  it('derives the extension from file.name when no extension prop is given', () => {
    const { container } = render(
      <FileTypeThumbnail file={{ name: 'report.docx' }} />
    );
    const span = container.querySelector('span');
    expect(span).toHaveTextContent('DOC');
    expect(span.className).toContain('bg-[#2b579a]');
  });

  it('handles a name with a query-string suffix after the extension', () => {
    const { container } = render(
      <FileTypeThumbnail file={{ name: 'photo.png?token=abc123' }} />
    );
    const span = container.querySelector('span');
    expect(span).toHaveTextContent('PNG');
    expect(span.className).toContain('bg-[#10b981]');
  });

  it('prefers file.extension over file.name when both are present', () => {
    const { container } = render(
      <FileTypeThumbnail file={{ extension: 'csv', name: 'whatever.pdf' }} />
    );
    const span = container.querySelector('span');
    expect(span).toHaveTextContent('CSV');
    expect(span.className).toContain('bg-[#10b981]');
  });

  it('falls back to a truncated uppercased label for unknown extensions', () => {
    const { container } = render(
      <FileTypeThumbnail file={{ extension: 'odtfile' }} />
    );
    const span = container.querySelector('span');
    // resolveStyle slices to first 4 chars and uppercases
    expect(span).toHaveTextContent('ODTF');
    expect(span.className).toContain('bg-muted');
    expect(span.className).toContain('text-foreground');
  });

  it('renders "FILE" when no file is provided (empty extension)', () => {
    const { container } = render(<FileTypeThumbnail file={null} />);
    const span = container.querySelector('span');
    expect(span).toHaveTextContent('FILE');
    expect(span.className).toContain('bg-muted');
  });

  it('renders "FILE" when file has no name and no extension', () => {
    const { container } = render(<FileTypeThumbnail file={{}} />);
    expect(container.querySelector('span')).toHaveTextContent('FILE');
  });

  it('renders "FILE" when name has no resolvable extension', () => {
    const { container } = render(
      <FileTypeThumbnail file={{ name: 'README' }} />
    );
    expect(container.querySelector('span')).toHaveTextContent('FILE');
  });

  it('merges a custom className into the span', () => {
    const { container } = render(
      <FileTypeThumbnail file={{ extension: 'md' }} className="custom-extra" />
    );
    const span = container.querySelector('span');
    expect(span).toHaveTextContent('MD');
    expect(span.className).toContain('custom-extra');
    expect(span.className).toContain('bg-primary');
  });

  it.each([
    ['doc', 'DOC', 'bg-[#2b579a]'],
    ['txt', 'TXT', 'bg-muted'],
    ['xls', 'XLS', 'bg-[#059669]'],
    ['xlsx', 'XLS', 'bg-[#059669]'],
    ['ppt', 'PPT', 'bg-[#d24726]'],
    ['pptx', 'PPT', 'bg-[#d24726]'],
    ['jpg', 'JPG', 'bg-[#059669]'],
    ['jpeg', 'JPG', 'bg-[#059669]'],
    ['webp', 'WEBP', 'bg-[#0d9488]'],
    ['gif', 'GIF', 'bg-[#8b5cf6]'],
    ['svg', 'SVG', 'bg-[#6366f1]'],
  ])('maps the %s extension to label %s', (ext, label, bg) => {
    const { container } = render(
      <FileTypeThumbnail file={{ extension: ext }} />
    );
    const span = container.querySelector('span');
    expect(span).toHaveTextContent(label);
    expect(span.className).toContain(bg);
  });

  it('always applies the base layout classes', () => {
    render(<FileTypeThumbnail file={{ extension: 'pdf' }} />);
    const span = screen.getByText('PDF');
    expect(span.className).toContain('inline-flex');
    expect(span.className).toContain('rounded-[3px]');
    expect(span.className).toContain('font-semibold');
  });
});
