import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// Control the data-loading hook so we can drive every render branch.
const mockUseAuthenticatedImage = vi.fn();
vi.mock('../useAuthenticatedImage', () => ({
  useAuthenticatedImage: (...args) => mockUseAuthenticatedImage(...args),
}));

// Light icon stubs so we can assert which state-icon is rendered.
vi.mock('lucide-react', () => ({
  AlertCircle: (props) => <svg data-testid="icon-alert" {...props} />,
  ImageOff: (props) => <svg data-testid="icon-imageoff" {...props} />,
  Loader2: (props) => <svg data-testid="icon-loader" {...props} />,
}));

import { GeneratedImagePreview } from '../GeneratedImagePreview';

const baseImage = {
  file_id: 'f1',
  file_name: 'cat.png',
  mime_type: 'image/png',
  stream_url: '/files/cat/stream',
  size: '800x600',
};

beforeEach(() => {
  mockUseAuthenticatedImage.mockReset();
});

describe('GeneratedImagePreview', () => {
  it('returns null when there is no stream_url', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: null,
      blob: null,
      loading: false,
      error: null,
    });

    const { container } = render(
      <GeneratedImagePreview image={{ ...baseImage, stream_url: undefined }} />
    );

    expect(container.firstChild).toBeNull();
    // Hook is still invoked with the (undefined) path + mime type.
    expect(mockUseAuthenticatedImage).toHaveBeenCalledWith(undefined, 'image/png');
  });

  it('returns null when image is undefined', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: null,
      blob: null,
      loading: false,
      error: null,
    });

    const { container } = render(<GeneratedImagePreview image={undefined} />);
    expect(container.firstChild).toBeNull();
    expect(mockUseAuthenticatedImage).toHaveBeenCalledWith(undefined, undefined);
  });

  it('renders the loading spinner while loading', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: null,
      blob: null,
      loading: true,
      error: null,
    });

    render(<GeneratedImagePreview image={baseImage} />);

    expect(screen.getByTestId('icon-loader')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByTestId('icon-alert')).not.toBeInTheDocument();
  });

  it('renders the error state when error and not loading', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: null,
      blob: null,
      loading: false,
      error: 'HTTP 500',
    });

    render(<GeneratedImagePreview image={baseImage} />);

    expect(screen.getByTestId('icon-alert')).toBeInTheDocument();
    expect(screen.getByText(/load image/i)).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('does not show error overlay when both error and loading are truthy', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: null,
      blob: null,
      loading: true,
      error: 'boom',
    });

    render(<GeneratedImagePreview image={baseImage} />);

    // loading takes precedence; error overlay (guarded by !loading) is hidden.
    expect(screen.getByTestId('icon-loader')).toBeInTheDocument();
    expect(screen.queryByTestId('icon-alert')).not.toBeInTheDocument();
  });

  it('renders the image with alt/width/height from the parsed size', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: 'blob:abc',
      blob: new Blob(['x']),
      loading: false,
      error: null,
    });

    render(<GeneratedImagePreview image={baseImage} />);

    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', 'blob:abc');
    expect(img).toHaveAttribute('alt', 'cat.png');
    // 800x600 <= MAX_DISPLAY_WIDTH(384)? 800>384 so scaled: round(800*384/800)=384, round(600*0.48)=288
    expect(img).toHaveAttribute('width', '384');
    expect(img).toHaveAttribute('height', '288');
  });

  it('falls back to default alt when file_name is missing', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: 'blob:def',
      blob: null,
      loading: false,
      error: null,
    });

    render(<GeneratedImagePreview image={{ ...baseImage, file_name: undefined }} />);

    expect(screen.getByRole('img')).toHaveAttribute('alt', 'Generated image');
  });

  it('renders the ImageOff placeholder when not loading, no error, no blobUrl', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: null,
      blob: null,
      loading: false,
      error: null,
    });

    render(<GeneratedImagePreview image={baseImage} />);

    expect(screen.getByTestId('icon-imageoff')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('is clickable and calls onPreview on click when loaded', () => {
    const blob = new Blob(['x']);
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: 'blob:abc',
      blob,
      loading: false,
      error: null,
    });
    const onPreview = vi.fn();

    render(<GeneratedImagePreview image={baseImage} onPreview={onPreview} />);

    const btn = screen.getByRole('button', { name: /open preview of cat\.png/i });
    expect(btn).toHaveAttribute('tabindex', '0');

    fireEvent.click(btn);
    expect(onPreview).toHaveBeenCalledTimes(1);
    expect(onPreview).toHaveBeenCalledWith({ image: baseImage, blob });
  });

  it('uses fallback aria-label when file_name is missing but clickable', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: 'blob:abc',
      blob: null,
      loading: false,
      error: null,
    });

    render(
      <GeneratedImagePreview
        image={{ ...baseImage, file_name: undefined }}
        onPreview={vi.fn()}
      />
    );

    expect(
      screen.getByRole('button', { name: /open preview of generated image/i })
    ).toBeInTheDocument();
  });

  it('activates onPreview via Enter and Space keys and ignores other keys', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: 'blob:abc',
      blob: null,
      loading: false,
      error: null,
    });
    const onPreview = vi.fn();

    render(<GeneratedImagePreview image={baseImage} onPreview={onPreview} />);

    const btn = screen.getByRole('button');

    fireEvent.keyDown(btn, { key: 'Enter' });
    expect(onPreview).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(btn, { key: ' ' });
    expect(onPreview).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(btn, { key: 'a' });
    expect(onPreview).toHaveBeenCalledTimes(2);
  });

  it('is not clickable while loading even if onPreview is provided', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: 'blob:abc',
      blob: null,
      loading: true,
      error: null,
    });
    const onPreview = vi.fn();

    render(<GeneratedImagePreview image={baseImage} onPreview={onPreview} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(onPreview).not.toHaveBeenCalled();
  });

  it('is not clickable when onPreview is not a function', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: 'blob:abc',
      blob: null,
      loading: false,
      error: null,
    });

    const { container } = render(
      <GeneratedImagePreview image={baseImage} onPreview="nope" />
    );

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    // The wrapper div is rendered (not a button).
    expect(container.firstChild).not.toBeNull();
  });

  it('is not clickable when there is no blobUrl yet', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: null,
      blob: null,
      loading: false,
      error: null,
    });

    render(<GeneratedImagePreview image={baseImage} onPreview={vi.fn()} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('applies the className passed in and a width style from parsed size', () => {
    mockUseAuthenticatedImage.mockReturnValue({
      blobUrl: 'blob:abc',
      blob: null,
      loading: false,
      error: null,
    });

    const { container } = render(
      <GeneratedImagePreview image={baseImage} className="my-extra-class" />
    );

    const wrapper = container.firstChild;
    expect(wrapper).toHaveClass('my-extra-class');
    expect(wrapper).toHaveStyle({ maxWidth: '100%' });
  });
});
