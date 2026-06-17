import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const authState = { blobUrl: null, blob: null, loading: false, error: null };

vi.mock('../useAuthenticatedImage', () => ({
  useAuthenticatedImage: () => authState,
}));

const openImagePreview = vi.fn();
let previewCallback = openImagePreview;

vi.mock('../ImagePreviewContext', () => ({
  useImagePreview: () => previewCallback,
}));

import { ChatImage } from '../ChatImage';

describe('ChatImage', () => {
  beforeEach(() => {
    authState.blobUrl = null;
    authState.blob = null;
    authState.loading = false;
    authState.error = null;
    previewCallback = openImagePreview;
    openImagePreview.mockClear();
  });

  it('returns null for empty src', () => {
    const { container } = render(<ChatImage src="" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders a direct (absolute) source as an image', () => {
    render(<ChatImage src="https://cdn.com/a.png" alt="pic" />);
    expect(screen.getByAltText('pic')).toHaveAttribute('src', 'https://cdn.com/a.png');
  });

  it('renders a data: source directly', () => {
    render(<ChatImage src="data:image/png;base64,xxx" alt="d" />);
    expect(screen.getByAltText('d')).toBeInTheDocument();
  });

  it('shows loading state for an auth-fetched source', () => {
    authState.loading = true;
    render(<ChatImage src="/api/v1/img" alt="x" />);
    expect(screen.getByText(/Loading image/)).toBeInTheDocument();
  });

  it('shows error state when fetch fails', () => {
    authState.error = 'boom';
    render(<ChatImage src="/api/v1/img" alt="MyImg" />);
    expect(screen.getByText(/MyImg/)).toBeInTheDocument();
  });

  it('renders blob image and makes it clickable for preview', () => {
    authState.blobUrl = 'blob:abc';
    authState.blob = new Blob(['x']);
    render(<ChatImage src="/api/v1/img" alt="clickable" />);
    const img = screen.getByAltText('clickable');
    expect(img).toHaveAttribute('src', 'blob:abc');
    fireEvent.click(img);
    expect(openImagePreview).toHaveBeenCalledWith(
      expect.objectContaining({ src: '/api/v1/img', alt: 'clickable' })
    );
  });

  it('opens preview on Enter key', () => {
    authState.blobUrl = 'blob:abc';
    render(<ChatImage src="/api/v1/img" alt="kbd" />);
    fireEvent.keyDown(screen.getByAltText('kbd'), { key: 'Enter' });
    expect(openImagePreview).toHaveBeenCalled();
  });

  it('is not clickable when no preview callback available', () => {
    previewCallback = null;
    render(<ChatImage src="https://cdn.com/a.png" alt="np" />);
    const img = screen.getByAltText('np');
    expect(img).not.toHaveAttribute('role', 'button');
  });
});
