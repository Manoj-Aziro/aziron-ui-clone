import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('../../generated-image/ChatImage', () => ({
  ChatImage: ({ src, alt, ...rest }) => (
    <img data-testid="chat-image" src={src} alt={alt} data-extra={rest['data-extra']} />
  ),
}));

import MarkdownImage, { MarkdownImage as Named } from '../MarkdownImage';

describe('MarkdownImage', () => {
  it('default and named export are the same component', () => {
    expect(MarkdownImage).toBe(Named);
  });

  it('forwards src and alt to ChatImage', () => {
    render(<MarkdownImage src="/api/v1/img" alt="diagram" />);
    const img = screen.getByTestId('chat-image');
    expect(img.getAttribute('src')).toBe('/api/v1/img');
    expect(img.getAttribute('alt')).toBe('diagram');
  });

  it('spreads remaining props onto ChatImage', () => {
    render(<MarkdownImage src="/x" alt="y" data-extra="zz" />);
    expect(screen.getByTestId('chat-image').getAttribute('data-extra')).toBe('zz');
  });

  it('renders without src/alt', () => {
    expect(() => render(<MarkdownImage />)).not.toThrow();
  });
});
