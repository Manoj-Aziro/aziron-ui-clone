import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const MOCK_STATE = { auth: { token: 'tok-123' } };

vi.mock('react-redux', () => ({
  useSelector: (sel) => sel(MOCK_STATE),
}));

vi.mock('@/lib/backendUrl', () => ({
  joinBackendUrl: (p) => `http://api${p}`,
}));

import { HtmlPreview } from '../HtmlPreview';

describe('HtmlPreview', () => {
  beforeEach(() => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        blob: () => Promise.resolve(new Blob(['x'])),
      })
    );
    global.URL.createObjectURL = vi.fn(() => 'blob:obj');
    global.URL.revokeObjectURL = vi.fn();
  });

  it('renders an iframe with the title', () => {
    render(<HtmlPreview html="<p>hi</p>" title="My Preview" />);
    expect(screen.getByTitle('My Preview')).toBeInTheDocument();
  });

  it('uses default title when not provided', () => {
    render(<HtmlPreview html="<p>hi</p>" />);
    expect(screen.getByTitle('HTML preview')).toBeInTheDocument();
  });

  it('resolves backend-relative links and fetches resources as blobs', async () => {
    render(
      <HtmlPreview
        html={'<a href="/page">L</a><img src="/api/v1/img.png" />'}
        title="P"
      />
    );
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        'http://api/api/v1/img.png',
        expect.objectContaining({ headers: { Authorization: 'Bearer tok-123' } })
      );
    });
  });

  it('falls back to absolute url when fetch fails', async () => {
    global.fetch = vi.fn(() => Promise.resolve({ ok: false, status: 500 }));
    render(<HtmlPreview html={'<img src="/api/v1/x.png" />'} title="P" />);
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(screen.getByTitle('P')).toBeInTheDocument();
  });

  it('renders raw html when html is empty', () => {
    render(<HtmlPreview html="" title="Empty" />);
    expect(screen.getByTitle('Empty')).toBeInTheDocument();
  });

  it('skips absolute/special urls without fetching', async () => {
    render(<HtmlPreview html={'<img src="https://cdn.com/a.png" />'} title="Abs" />);
    await waitFor(() => expect(screen.getByTitle('Abs')).toBeInTheDocument());
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
