import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ChatBotIcon } from '../ChatBotIcon';

describe('ChatBotIcon', () => {
  it('renders an svg with the bot root group', () => {
    const { container } = render(<ChatBotIcon />);
    const svg = container.querySelector('svg');
    expect(svg).toBeTruthy();
    expect(container.querySelector('.bot-root')).toBeTruthy();
  });

  it('applies the className prop to the svg element', () => {
    const { container } = render(<ChatBotIcon className="size-8 text-primary" />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveClass('size-8');
    expect(svg).toHaveClass('text-primary');
  });

  it('renders without a className without throwing', () => {
    expect(() => render(<ChatBotIcon />)).not.toThrow();
  });
});
