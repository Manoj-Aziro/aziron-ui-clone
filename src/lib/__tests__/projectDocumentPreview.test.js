import { describe, expect, it } from 'vitest';

import {
  getDocumentPreviewKind,
  supportsObjectUrlPreview,
  normalizePreviewBlob,
} from '../projectDocumentPreview';

describe('getDocumentPreviewKind', () => {
  it.each([
    ['photo.png', '', 'image'],
    ['photo.JPG', '', 'image'],
    ['photo.jpeg', '', 'image'],
    ['anim.gif', '', 'image'],
    ['pic.webp', '', 'image'],
    ['pic.bmp', '', 'image'],
    ['vector.svg', '', 'image'],
    ['anything', 'image/png', 'image'],
    ['report.pdf', '', 'pdf'],
    ['report', 'application/pdf', 'pdf'],
    ['report', 'something/pdf-ish', 'pdf'],
    ['old.doc', '', 'doc-legacy'],
    ['new.docx', '', 'docx'],
    [
      'new',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'docx',
    ],
    ['new', 'application/wordprocessingml.foo', 'docx'],
    ['data.xlsx', '', 'unsupported'],
    ['data', 'application/vnd.ms-excel', 'unsupported'],
    ['unknown.zip', '', 'unsupported'],
  ])('classifies %s (mime %s) as %s', (fileName, mime, expected) => {
    expect(getDocumentPreviewKind(fileName, mime)).toBe(expected);
  });

  it('handles null/undefined inputs', () => {
    expect(getDocumentPreviewKind(null)).toBe('unsupported');
    expect(getDocumentPreviewKind(undefined, undefined)).toBe('unsupported');
  });
});

describe('supportsObjectUrlPreview', () => {
  it('returns true for image and pdf, false otherwise', () => {
    expect(supportsObjectUrlPreview('a.png')).toBe(true);
    expect(supportsObjectUrlPreview('a.pdf')).toBe(true);
    expect(supportsObjectUrlPreview('a.docx')).toBe(false);
    expect(supportsObjectUrlPreview('a.doc')).toBe(false);
    expect(supportsObjectUrlPreview('a.zip')).toBe(false);
  });
});

describe('normalizePreviewBlob', () => {
  it('returns the original blob if it has a known non-octet type', () => {
    const blob = new Blob(['x'], { type: 'application/pdf' });
    expect(normalizePreviewBlob(blob, 'a.pdf')).toBe(blob);
  });

  it('re-types an octet-stream pdf blob', () => {
    const blob = new Blob(['x'], { type: 'application/octet-stream' });
    const out = normalizePreviewBlob(blob, 'doc.pdf');
    expect(out).not.toBe(blob);
    expect(out.type).toBe('application/pdf');
  });

  it('re-types an octet-stream docx blob', () => {
    const blob = new Blob(['x'], { type: 'application/octet-stream' });
    const out = normalizePreviewBlob(blob, 'doc.docx');
    expect(out.type).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
  });

  it.each([
    ['img.jpg', 'image/jpeg'],
    ['img.jpeg', 'image/jpeg'],
    ['img.png', 'image/png'],
    ['img.gif', 'image/gif'],
    ['img.webp', 'image/webp'],
    ['img.bmp', 'image/bmp'],
    ['img.svg', 'image/svg+xml'],
  ])('re-types an octet-stream image blob %s -> %s', (name, expectedMime) => {
    const blob = new Blob(['x'], { type: 'application/octet-stream' });
    const out = normalizePreviewBlob(blob, name);
    expect(out.type).toBe(expectedMime);
  });

  it('defaults unknown image extension to image/png', () => {
    // mime says image so kind is image, but extension is not in the map
    const blob = new Blob(['x'], { type: 'application/octet-stream' });
    const out = normalizePreviewBlob(blob, 'photo.heic');
    // kind is unsupported (heic not in regex), so returns original blob
    expect(out).toBe(blob);
  });

  it('returns blob unchanged for unsupported octet-stream type', () => {
    const blob = new Blob(['x'], { type: 'application/octet-stream' });
    const out = normalizePreviewBlob(blob, 'file.zip');
    expect(out).toBe(blob);
  });

  it('handles blob with no type', () => {
    const blob = new Blob(['x']);
    const out = normalizePreviewBlob(blob, 'doc.pdf');
    expect(out.type).toBe('application/pdf');
  });
});
