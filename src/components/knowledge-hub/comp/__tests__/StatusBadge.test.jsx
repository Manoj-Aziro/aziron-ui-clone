import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import StatusBadge from '../StatusBadge';

describe('StatusBadge', () => {
  it('renders a known status label', () => {
    render(<StatusBadge status="completed" />);
    expect(screen.getByText('Ready')).toBeInTheDocument();
  });

  it('renders the failed status label', () => {
    render(<StatusBadge status="failed" />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
  });

  it('falls back to the uploaded label for an unknown status', () => {
    render(<StatusBadge status="not-a-real-status" />);
    expect(screen.getByText('Uploaded')).toBeInTheDocument();
  });

  it('falls back to the uploaded label when no status is provided', () => {
    render(<StatusBadge />);
    expect(screen.getByText('Uploaded')).toBeInTheDocument();
  });
});
