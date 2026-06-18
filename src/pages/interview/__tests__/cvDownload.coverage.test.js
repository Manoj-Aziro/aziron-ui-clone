import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the interview API client (default export with a .get method)
vi.mock('@/lib/interviewApiClient', () => ({
  __esModule: true,
  default: { get: vi.fn() },
}));

import interviewApiClient from '@/lib/interviewApiClient';
import { hasMNHCV, downloadCandidateCV } from '@/pages/interview/cvDownload';
import { API_ENDPOINTS } from '@/constants';

// Helper to build a headers object backed by a Map-like get()
const mapHeaders = (entries) => {
  const map = new Map(Object.entries(entries).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    get: (name) => (map.has(name.toLowerCase()) ? map.get(name.toLowerCase()) : undefined),
  };
};

describe('hasMNHCV', () => {
  it('returns true for mynexthire candidate with resume_url', () => {
    expect(hasMNHCV({ external_source: 'mynexthire', resume_url: 'http://x/cv.pdf' })).toBe(true);
  });

  it('returns true for mynexthire candidate with cv_file_name', () => {
    expect(hasMNHCV({ external_source: 'mynexthire', cv_file_name: 'cv.pdf' })).toBe(true);
  });

  it('returns false when external_source is not mynexthire', () => {
    expect(hasMNHCV({ external_source: 'other', resume_url: 'http://x/cv.pdf' })).toBe(false);
  });

  it('returns false when there is no resume_url or cv_file_name', () => {
    expect(hasMNHCV({ external_source: 'mynexthire' })).toBe(false);
  });

  it('returns false for null/undefined candidate', () => {
    expect(hasMNHCV(null)).toBe(false);
    expect(hasMNHCV(undefined)).toBe(false);
  });
});

describe('downloadCandidateCV', () => {
  let createObjectURL;
  let revokeObjectURL;
  let appendSpy;
  let clickSpy;
  let removeSpy;
  let setTimeoutSpy;

  const makeAnchor = (captured) => ({
    set download(v) {
      captured.download = v;
    },
    get download() {
      return captured.download;
    },
    href: '',
    click: clickSpy,
    remove: removeSpy,
  });

  beforeEach(() => {
    vi.clearAllMocks();

    createObjectURL = vi.fn(() => 'blob:mock-url');
    revokeObjectURL = vi.fn();
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    appendSpy = vi.spyOn(document.body, 'appendChild').mockImplementation(() => {});
    clickSpy = vi.fn();
    removeSpy = vi.fn();

    // Run the scheduled cleanup synchronously so revokeObjectURL is exercised.
    setTimeoutSpy = vi.spyOn(window, 'setTimeout').mockImplementation((fn) => {
      fn();
      return 1;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls the correct endpoint with blob responseType', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    interviewApiClient.get.mockResolvedValue({
      data: new Blob(['pdf'], { type: 'application/pdf' }),
      headers: mapHeaders({}),
    });

    await downloadCandidateCV({ id: 42, name: 'Jane' });

    expect(interviewApiClient.get).toHaveBeenCalledWith(
      API_ENDPOINTS.INTERVIEW.CANDIDATE_CV_DOWNLOAD(42),
      { responseType: 'blob' }
    );
  });

  it('uses the returned Blob directly and triggers the download flow', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    const blob = new Blob(['pdf'], { type: 'application/pdf' });
    interviewApiClient.get.mockResolvedValue({
      data: blob,
      headers: mapHeaders({ 'content-type': 'application/pdf' }),
    });

    await downloadCandidateCV({ id: 1, name: 'Jane Doe' });

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(appendSpy).toHaveBeenCalled();
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(removeSpy).toHaveBeenCalledTimes(1);
    expect(setTimeoutSpy).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
  });

  it('wraps non-Blob data in a Blob using content-type header', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    interviewApiClient.get.mockResolvedValue({
      data: 'raw-bytes',
      headers: mapHeaders({ 'content-type': 'text/plain' }),
    });

    await downloadCandidateCV({ id: 2, name: 'Bob' });

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blobArg = createObjectURL.mock.calls[0][0];
    expect(blobArg).toBeInstanceOf(Blob);
    expect(blobArg.type).toBe('text/plain');
  });

  it('defaults content-type to application/octet-stream when missing', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    interviewApiClient.get.mockResolvedValue({
      data: 'raw-bytes',
      headers: mapHeaders({}),
    });

    await downloadCandidateCV({ id: 3, name: 'Carol' });

    const blobArg = createObjectURL.mock.calls[0][0];
    expect(blobArg).toBeInstanceOf(Blob);
    expect(blobArg.type).toBe('application/octet-stream');
  });

  it('uses the x-aziron-file-name header (decoded) for the file name', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    interviewApiClient.get.mockResolvedValue({
      data: new Blob(['x']),
      headers: mapHeaders({ 'x-aziron-file-name': 'My%20CV%20File.pdf' }),
    });

    await downloadCandidateCV({ id: 4, name: 'Dan' });

    expect(captured.download).toBe('My CV File.pdf');
  });

  it('falls back to raw x-aziron-file-name when decode throws', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    // '%E0%A4%A' is an invalid percent-encoding -> decodeURIComponent throws.
    interviewApiClient.get.mockResolvedValue({
      data: new Blob(['x']),
      headers: mapHeaders({ 'x-aziron-file-name': '%E0%A4%A' }),
    });

    await downloadCandidateCV({ id: 5, name: 'Eve' });

    expect(captured.download).toBe('%E0%A4%A');
  });

  it('parses filename*=UTF-8 from content-disposition (decoded)', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    interviewApiClient.get.mockResolvedValue({
      data: new Blob(['x']),
      headers: mapHeaders({
        'content-disposition': "attachment; filename*=UTF-8''Re%CC%81sume.pdf",
      }),
    });

    await downloadCandidateCV({ id: 6, name: 'Frank' });

    expect(captured.download).toContain('sume');
  });

  it('falls back to raw UTF-8 match when its decode throws', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    interviewApiClient.get.mockResolvedValue({
      data: new Blob(['x']),
      headers: mapHeaders({
        'content-disposition': "attachment; filename*=UTF-8''%E0%A4%A",
      }),
    });

    await downloadCandidateCV({ id: 7, name: 'Grace' });

    expect(captured.download).toBe('%E0%A4%A');
  });

  it('parses quoted filename from content-disposition', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    interviewApiClient.get.mockResolvedValue({
      data: new Blob(['x']),
      headers: mapHeaders({
        'content-disposition': 'attachment; filename="quoted-resume.pdf"',
      }),
    });

    await downloadCandidateCV({ id: 8, name: 'Heidi' });

    expect(captured.download).toBe('quoted-resume.pdf');
  });

  it('parses plain (unquoted) filename and trims it', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    interviewApiClient.get.mockResolvedValue({
      data: new Blob(['x']),
      headers: mapHeaders({
        'content-disposition': 'attachment; filename=  plain-resume.pdf ',
      }),
    });

    await downloadCandidateCV({ id: 9, name: 'Ivan' });

    expect(captured.download).toBe('plain-resume.pdf');
  });

  it('falls back to "<name>-cv.pdf" when no filename headers exist', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    interviewApiClient.get.mockResolvedValue({
      data: new Blob(['x']),
      headers: mapHeaders({}),
    });

    await downloadCandidateCV({ id: 10, name: 'Judy' });

    expect(captured.download).toBe('Judy-cv.pdf');
  });

  it('falls back to "candidate-cv.pdf" when name is missing', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    interviewApiClient.get.mockResolvedValue({
      data: new Blob(['x']),
      headers: mapHeaders({}),
    });

    await downloadCandidateCV({ id: 11 });

    expect(captured.download).toBe('candidate-cv.pdf');
  });

  it('reads header values from a plain object (no get method, lowercased keys)', async () => {
    const captured = {};
    vi.spyOn(document, 'createElement').mockImplementation(() => makeAnchor(captured));
    interviewApiClient.get.mockResolvedValue({
      data: 'bytes',
      // Plain object with exact lowercase keys -> exercises headers?.[name] path
      headers: { 'x-aziron-file-name': 'PlainObj.pdf', 'content-type': 'application/pdf' },
    });

    await downloadCandidateCV({ id: 12, name: 'Karl' });

    expect(captured.download).toBe('PlainObj.pdf');
    const blobArg = createObjectURL.mock.calls[0][0];
    expect(blobArg.type).toBe('application/pdf');
  });
});
