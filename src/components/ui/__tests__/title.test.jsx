import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Title } from '../title';

describe('Title', () => {
  it('renders default h1 slot', () => {
    render(<Title>Heading</Title>);
    const el = screen.getByText('Heading');
    expect(el.tagName).toBe('H1');
  });

  it('renders h6 slot', () => {
    render(<Title slot="h6">Small</Title>);
    const el = screen.getByText('Small');
    expect(el.tagName).toBe('H6');
  });

  it('applies custom className and passes props through', () => {
    render(
      <Title className="custom-class" data-testid="title">
        Content
      </Title>
    );
    const el = screen.getByTestId('title');
    expect(el.className).toContain('custom-class');
  });
});
