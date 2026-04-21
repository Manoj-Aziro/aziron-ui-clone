import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CreateNewIcon } from '../CreateNewIcon';
import { ChatGptIcon } from '../chatgpt-icon';
import { GDriveIcon } from '../g-drive-icon';

describe('basic icon components', () => {
  it('renders CreateNewIcon image with expected alt and dimensions', () => {
    render(<CreateNewIcon />);

    const img = screen.getByRole('img', { name: 'create new icon' });
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('width', '125');
    expect(img).toHaveAttribute('height', '27');
  });

  it('renders GDriveIcon image with expected alt and dimensions', () => {
    render(<GDriveIcon />);

    const img = screen.getByRole('img', { name: 'G-Drive Icon' });
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('width', '34');
    expect(img).toHaveAttribute('height', '32');
  });

  it('renders ChatGptIcon with merged className and forwards svg props', () => {
    render(<ChatGptIcon className="custom-size" data-testid="chatgpt-icon" aria-label="chatgpt" />);

    const svg = screen.getByTestId('chatgpt-icon');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveClass('h-full');
    expect(svg).toHaveClass('w-full');
    expect(svg).toHaveClass('custom-size');
    expect(svg).toHaveAttribute('aria-label', 'chatgpt');
  });
});
