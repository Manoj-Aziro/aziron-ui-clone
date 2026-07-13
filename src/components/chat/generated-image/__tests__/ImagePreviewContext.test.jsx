import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import ImagePreviewContext, {
  ImagePreviewProvider,
  useImagePreview,
} from '../ImagePreviewContext';

function Consumer() {
  const cb = useImagePreview();
  return <div>{typeof cb === 'function' ? 'has-callback' : 'no-callback'}</div>;
}

describe('ImagePreviewContext', () => {
  it('default context value is null', () => {
    render(<Consumer />);
    expect(screen.getByText('no-callback')).toBeInTheDocument();
  });

  it('provider supplies the callback', () => {
    render(
      <ImagePreviewProvider onImagePreview={vi.fn()}>
        <Consumer />
      </ImagePreviewProvider>
    );
    expect(screen.getByText('has-callback')).toBeInTheDocument();
  });

  it('provider with default null prop yields no callback', () => {
    render(
      <ImagePreviewProvider>
        <Consumer />
      </ImagePreviewProvider>
    );
    expect(screen.getByText('no-callback')).toBeInTheDocument();
  });

  it('exports the raw context as default', () => {
    expect(ImagePreviewContext).toBeTruthy();
    expect(ImagePreviewContext.Provider).toBeTruthy();
  });
});
