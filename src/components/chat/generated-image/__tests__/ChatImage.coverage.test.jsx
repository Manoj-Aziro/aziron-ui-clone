import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock the auth-image hook so we can drive every loading/error/success branch.
const mockUseAuthenticatedImage = vi.fn();
vi.mock('../useAuthenticatedImage', () => ({
  useAuthenticatedImage: (src, mimeType) => mockUseAuthenticatedImage(src, mimeType),
}));

// Mock the preview context hook so we can toggle whether a preview surface exists.
const mockUseImagePreview = vi.fn();
vi.mock('../ImagePreviewContext', () => ({
  useImagePreview: () => mockUseImagePreview(),
}));

// Tiny icon stubs.
vi.mock('lucide-react', () => ({
  AlertCircle: (props) => <span data-testid="icon-alert" {...props} />,
  Loader2: (props) => <span data-testid="icon-loader" {...props} />,
}));

import { ChatImage } from '../ChatImage';

const IDLE = { blobUrl: null, blob: null, loading: false, error: null };

beforeEach(() => {
  mockUseAuthenticatedImage.mockReset();
  mockUseImagePreview.mockReset();
  mockUseAuthenticatedImage.mockReturnValue(IDLE);
  mockUseImagePreview.mockReturnValue(vi.fn());
});

describe('ChatImage - guard clauses', () => {
  it('returns null when src is not a string', () => {
    const { container } = render(<ChatImage src={123} alt="x" />);
    expect(container.firstChild).toBeNull();
  });

  it('returns null when src is an empty string', () => {
    const { container } = render(<ChatImage src="" alt="x" />);
    expect(container.firstChild).toBeNull();
  });

  it('returns null when src is undefined', () => {
    const { container } = render(<ChatImage alt="x" />);
    expect(container.firstChild).toBeNull();
  });
});

describe('ChatImage - direct (non-auth) sources', () => {
  it('does not call the auth-fetch hook for an http(s) url', () => {
    render(<ChatImage src="https://example.com/a.png" alt="abs" />);
    expect(mockUseAuthenticatedImage).toHaveBeenCalledWith(null, undefined);
  });

  it('does not call the auth-fetch hook for a protocol-relative url', () => {
    render(<ChatImage src="//cdn.example.com/a.png" alt="rel" />);
    expect(mockUseAuthenticatedImage).toHaveBeenCalledWith(null, undefined);
  });

  it('does not call the auth-fetch hook for a data: url', () => {
    render(<ChatImage src="data:image/png;base64,AAAA" alt="data" />);
    expect(mockUseAuthenticatedImage).toHaveBeenCalledWith(null, undefined);
  });

  it('does not call the auth-fetch hook for a blob: url', () => {
    render(<ChatImage src="blob:http://x/123" alt="blob" />);
    expect(mockUseAuthenticatedImage).toHaveBeenCalledWith(null, undefined);
  });

  it('renders an img using the direct src as-is', () => {
    render(<ChatImage src="https://example.com/a.png" alt="abs" />);
    const img = screen.getByRole('button');
    expect(img.tagName).toBe('IMG');
    expect(img).toHaveAttribute('src', 'https://example.com/a.png');
    expect(img).toHaveAttribute('alt', 'abs');
    expect(img).toHaveAttribute('draggable', 'false');
  });
});

describe('ChatImage - auth-fetched sources', () => {
  it('passes the relative src and mimeType to the auth-fetch hook', () => {
    render(<ChatImage src="files/123/stream" alt="rel" mimeType="image/png" />);
    expect(mockUseAuthenticatedImage).toHaveBeenCalledWith('files/123/stream', 'image/png');
  });

  it('renders a loading indicator while the auth fetch is in flight', () => {
    mockUseAuthenticatedImage.mockReturnValue({ ...IDLE, loading: true });
    render(<ChatImage src="files/123/stream" alt="rel" />);
    expect(screen.getByTestId('icon-loader')).toBeInTheDocument();
    expect(screen.getByText('Loading image…')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('renders an error indicator when the auth fetch errors', () => {
    mockUseAuthenticatedImage.mockReturnValue({ ...IDLE, error: 'HTTP 500' });
    render(<ChatImage src="files/123/stream" alt="My Pic" />);
    expect(screen.getByTestId('icon-alert')).toBeInTheDocument();
    expect(screen.getByText(/My Pic.+couldn.+t be loaded/)).toBeInTheDocument();
  });

  it('renders the fallback "Image" label in the error state when alt is missing', () => {
    mockUseAuthenticatedImage.mockReturnValue({ ...IDLE, error: 'boom' });
    render(<ChatImage src="files/123/stream" />);
    expect(screen.getByText(/Image.+couldn.+t be loaded/)).toBeInTheDocument();
  });

  it('renders the error indicator when there is no blobUrl and no error', () => {
    mockUseAuthenticatedImage.mockReturnValue(IDLE); // loading false, no blobUrl, no error
    render(<ChatImage src="files/123/stream" alt="rel" />);
    expect(screen.getByTestId('icon-alert')).toBeInTheDocument();
  });

  it('renders the img using the resolved blobUrl on success', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      ...IDLE,
      blobUrl: 'blob:resolved-123',
      blob: new Blob(['x']),
    });
    render(<ChatImage src="files/123/stream" alt="rel" />);
    const img = screen.getByRole('button');
    expect(img).toHaveAttribute('src', 'blob:resolved-123');
  });
});

describe('ChatImage - clickable / preview behaviour', () => {
  it('opens the preview with src/alt/mimeType/blob on click', () => {
    const openPreview = vi.fn();
    mockUseImagePreview.mockReturnValue(openPreview);
    mockUseAuthenticatedImage.mockReturnValue({
      ...IDLE,
      blobUrl: 'blob:resolved-1',
      blob: 'BLOB',
    });
    render(<ChatImage src="files/1/stream" alt="rel" mimeType="image/jpeg" />);
    fireEvent.click(screen.getByRole('button'));
    expect(openPreview).toHaveBeenCalledWith({
      src: 'files/1/stream',
      alt: 'rel',
      mimeType: 'image/jpeg',
      blob: 'BLOB',
    });
  });

  it('opens the preview on Enter key', () => {
    const openPreview = vi.fn();
    mockUseImagePreview.mockReturnValue(openPreview);
    render(<ChatImage src="https://example.com/a.png" alt="abs" />);
    const img = screen.getByRole('button');
    const ev = fireEvent.keyDown(img, { key: 'Enter' });
    expect(ev).toBe(false); // preventDefault was called
    expect(openPreview).toHaveBeenCalledTimes(1);
  });

  it('opens the preview on Space key', () => {
    const openPreview = vi.fn();
    mockUseImagePreview.mockReturnValue(openPreview);
    render(<ChatImage src="https://example.com/a.png" alt="abs" />);
    fireEvent.keyDown(screen.getByRole('button'), { key: ' ' });
    expect(openPreview).toHaveBeenCalledTimes(1);
  });

  it('does not open the preview on other keys', () => {
    const openPreview = vi.fn();
    mockUseImagePreview.mockReturnValue(openPreview);
    render(<ChatImage src="https://example.com/a.png" alt="abs" />);
    fireEvent.keyDown(screen.getByRole('button'), { key: 'a' });
    expect(openPreview).not.toHaveBeenCalled();
  });

  it('exposes accessibility attributes when clickable', () => {
    render(<ChatImage src="https://example.com/a.png" alt="My Alt" />);
    const img = screen.getByRole('button');
    expect(img).toHaveAttribute('tabindex', '0');
    expect(img).toHaveAttribute('aria-label', 'Open preview of My Alt');
  });

  it('uses the "image" fallback in the aria-label when alt is missing', () => {
    render(<ChatImage src="https://example.com/a.png" />);
    const img = screen.getByRole('button');
    expect(img).toHaveAttribute('aria-label', 'Open preview of image');
  });

  it('renders a non-clickable img when no preview surface is available', () => {
    mockUseImagePreview.mockReturnValue(null);
    const { container } = render(<ChatImage src="https://example.com/a.png" alt="abs" />);
    const img = container.querySelector('img');
    expect(img).toBeInTheDocument();
    expect(img).not.toHaveAttribute('role', 'button');
    expect(img).not.toHaveAttribute('tabindex');
    // alt falls back to empty string when not clickable + alt missing path covered separately
    expect(img).toHaveAttribute('alt', 'abs');
  });

  it('does nothing on click when not clickable (no preview fn)', () => {
    mockUseImagePreview.mockReturnValue(null);
    const { container } = render(<ChatImage src="https://example.com/a.png" alt="abs" />);
    const img = container.querySelector('img');
    // No onClick handler attached; clicking must not throw.
    fireEvent.click(img);
    expect(img).toBeInTheDocument();
  });

  it('uses empty string alt attribute when alt is omitted', () => {
    mockUseImagePreview.mockReturnValue(null);
    const { container } = render(<ChatImage src="https://example.com/a.png" />);
    expect(container.querySelector('img')).toHaveAttribute('alt', '');
  });
});

describe('ChatImage - passthrough props', () => {
  it('forwards className, style and arbitrary rest props to the img', () => {
    render(
      <ChatImage
        src="https://example.com/a.png"
        alt="abs"
        className="custom-class"
        style={{ width: 200 }}
        data-extra="yes"
      />
    );
    const img = screen.getByRole('button');
    expect(img.className).toContain('custom-class');
    expect(img).toHaveStyle({ width: '200px' });
    expect(img).toHaveAttribute('data-extra', 'yes');
  });
});
