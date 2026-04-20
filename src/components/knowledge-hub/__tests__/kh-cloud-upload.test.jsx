import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import KhCloudUpload from '../kh-cloud-upload';

vi.mock('../kh-footer', () => ({
  default: () => <div>FooterMock</div>,
}));

describe('KhCloudUpload', () => {
  it('renders cloud connection options and footer', () => {
    render(<KhCloudUpload />);

    expect(screen.getByText('OAuth2 (Google Drive)')).toBeInTheDocument();
    expect(screen.getByText('OAUTH')).toBeInTheDocument();
    expect(screen.getByText('Provide OAuth Client and Secret')).toBeInTheDocument();
    expect(screen.getByText('FooterMock')).toBeInTheDocument();
  });
});
