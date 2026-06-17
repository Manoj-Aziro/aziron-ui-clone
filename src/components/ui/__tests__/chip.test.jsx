import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Chip } from '../chip';

const USER = { id: 1, name: 'Alice' };

describe('Chip', () => {
  it('renders user name', () => {
    render(<Chip user={USER} />);
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('does not render remove button when onRemove is absent', () => {
    render(<Chip user={USER} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('renders and fires remove button', () => {
    const onRemove = vi.fn();
    render(<Chip user={USER} onRemove={onRemove} className="extra" />);
    fireEvent.click(screen.getByRole('button'));
    expect(onRemove).toHaveBeenCalledWith(1);
  });
});
