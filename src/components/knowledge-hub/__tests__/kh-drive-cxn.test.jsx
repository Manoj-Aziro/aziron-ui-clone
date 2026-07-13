import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import KhDriveCxn from '../kh-drive-cxn';

vi.mock('../kh-footer', () => ({
  default: () => <div>FooterMock</div>,
}));

describe('KhDriveCxn', () => {
  it('renders drive connection card and add button', () => {
    render(<KhDriveCxn />);

    expect(screen.getByText("Elsa's Google Drive connection")).toBeInTheDocument();
    expect(screen.getByText(/Connected by Elsa's/)).toBeInTheDocument();
    expect(screen.getByText('Add Another Connection')).toBeInTheDocument();
    expect(screen.getByText('FooterMock')).toBeInTheDocument();
  });
});
