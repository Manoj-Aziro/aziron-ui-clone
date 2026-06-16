import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
}));

vi.mock('@/lib/interviewApiClient', () => ({
  default: {
    get: (...args) => mocks.get(...args),
  },
}));

import { downloadCandidateCV, hasMNHCV } from '../cvDownload';

describe('hasMNHCV', () => {
  it.each([
    ['mynexthire + resume_url', { external_source: 'mynexthire', resume_url: 'u' }, true],
    ['mynexthire + cv_file_name', { external_source: 'mynexthire', cv_file_name: 'cv.pdf' }, true],
    ['mynexthire but no file', { external_source: 'mynexthire' }, false],
    ['wrong source', { external_source: 'other', resume_url: 'u' }, false],
    ['null candidate', null, false],
    ['undefined candidate', undefined, false],
  ])('%s', (_label, candidate, expected) => {
    expect(hasMNHCV(candidate)).toBe(expected);
  });
});

describe('downloadCandidateCV', () => {
  let createObjectURL;
  let revokeObjectURL;
  let appendSpy;
  let removeSpy;
  let clickSpy;

  beforeEach(() => {
    mocks.get.mockReset();
    createObjectURL = vi.fn(() => 'blob:url');
    revokeObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    clickSpy = vi.fn();
    appendSpy = vi.spyOn(document.body, 'appendChild').mockImplementation((node) => node);
    removeSpy = vi.fn();
    vi.spyOn(document, 'createElement').mockImplementation(() => ({
      set href(v) {
        this._href = v;
      },
      get href() {
        return this._href;
      },
      download: '',
      click: clickSpy,
      remove: removeSpy,
    }));
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('downloads a blob using x-aziron-file-name header (Map headers)', async () => {
    const headers = new Map([
      ['x-aziron-file-name', encodeURIComponent('résumé.pdf')],
      ['content-type', 'application/pdf'],
    ]);
    mocks.get.mockResolvedValue({ data: new Blob(['x']), headers });

    await downloadCandidateCV({ id: 'c1', name: 'Asha' });

    expect(mocks.get).toHaveBeenCalledWith('/api/v1/ta/candidates/c1/cv-download', {
      responseType: 'blob',
    });
    expect(createObjectURL).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalled();
    expect(removeSpy).toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:url');
  });

  it('falls back to UTF-8 content-disposition filename (plain object headers)', async () => {
    const headers = {
      'content-disposition': "attachment; filename*=UTF-8''cv%20file.pdf",
    };
    mocks.get.mockResolvedValue({ data: new Uint8Array([1, 2, 3]), headers });

    await downloadCandidateCV({ id: 'c2', name: 'Bob' });
    expect(clickSpy).toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
  });

  it('falls back to quoted content-disposition filename', async () => {
    const headers = { 'content-disposition': 'attachment; filename="resume.docx"' };
    mocks.get.mockResolvedValue({ data: 'text-body', headers });

    await downloadCandidateCV({ id: 'c3', name: 'Cara' });
    expect(clickSpy).toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
  });

  it('falls back to plain content-disposition filename', async () => {
    const headers = { 'content-disposition': 'attachment; filename=plain.pdf' };
    mocks.get.mockResolvedValue({ data: 'text-body', headers });

    await downloadCandidateCV({ id: 'c4', name: 'Dan' });
    expect(clickSpy).toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
  });

  it('uses default filename when no headers present and no name', async () => {
    mocks.get.mockResolvedValue({ data: new Blob(['x']), headers: {} });

    await downloadCandidateCV({ id: 'c5' });
    expect(clickSpy).toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
  });

  it('returns the encoded name when decodeURIComponent throws', async () => {
    const headers = { 'x-aziron-file-name': '%E0%A4%A' };
    mocks.get.mockResolvedValue({ data: new Blob(['x']), headers });

    await downloadCandidateCV({ id: 'c6', name: 'Eve' });
    expect(clickSpy).toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
  });

  it('returns the raw utf8 match when decodeURIComponent throws on disposition', async () => {
    const headers = { 'content-disposition': "attachment; filename*=UTF-8''%E0%A4%A" };
    mocks.get.mockResolvedValue({ data: new Blob(['x']), headers });

    await downloadCandidateCV({ id: 'c7', name: 'Fae' });
    expect(clickSpy).toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
  });
});
