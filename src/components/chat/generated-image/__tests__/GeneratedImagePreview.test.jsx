import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const authState = { blobUrl: null, blob: null, loading: false, error: null };

vi.mock('../useAuthenticatedImage', () => ({
  useAuthenticatedImage: () => authState,
}));

import { GeneratedImagePreview } from '../GeneratedImagePreview';

const image = {
  file_id: 'f1',
  file_name: 'art.png',
  mime_type: 'image/png',
  stream_url: '/api/v1/gen/stream',
  size: '512x512',
};

describe('GeneratedImagePreview', () => {
  beforeEach(() => {
    authState.blobUrl = null;
    authState.blob = null;
    authState.loading = false;
    authState.error = null;
  });

  it('returns null without a stream path', () => {
    const { container } = render(<GeneratedImagePreview image={{}} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a spinner while loading', () => {
    authState.loading = true;
    const { container } = render(<GeneratedImagePreview image={image} />);
    expect(container.querySelector('.animate-spin')).toBeTruthy();
  });

  it('renders an error message when load fails', () => {
    authState.error = 'nope';
    render(<GeneratedImagePreview image={image} />);
    expect(screen.getByText(/Couldn/)).toBeInTheDocument();
  });

  it('renders the image once a blob url resolves', () => {
    authState.blobUrl = 'blob:img';
    render(<GeneratedImagePreview image={image} />);
    expect(screen.getByAltText('art.png')).toHaveAttribute('src', 'blob:img');
  });

  it('renders an empty placeholder when no blob and not loading/error', () => {
    const { container } = render(<GeneratedImagePreview image={image} />);
    expect(container.firstChild).toBeTruthy();
  });

  it('is clickable and fires onPreview when blob is ready', () => {
    authState.blobUrl = 'blob:img';
    authState.blob = new Blob(['x']);
    const onPreview = vi.fn();
    render(<GeneratedImagePreview image={image} onPreview={onPreview} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onPreview).toHaveBeenCalledWith(expect.objectContaining({ image }));
  });

  it('opens preview on Space key', () => {
    authState.blobUrl = 'blob:img';
    const onPreview = vi.fn();
    render(<GeneratedImagePreview image={image} onPreview={onPreview} />);
    fireEvent.keyDown(screen.getByRole('button'), { key: ' ' });
    expect(onPreview).toHaveBeenCalled();
  });
});
