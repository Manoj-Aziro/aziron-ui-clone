import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AccountSection from '../AccountSection';

vi.mock('@/components/ui/avatar', () => ({
  Avatar: ({ children, ...props }) => (
    <div data-testid="avatar" {...props}>
      {children}
    </div>
  ),
  AvatarFallback: ({ children, ...props }) => (
    <div data-testid="avatar-fallback" {...props}>
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardDescription: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardContent: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('@/components/ui/input', () => ({
  Input: (props) => <input {...props} />,
}));

vi.mock('@/components/ui/label', () => ({
  Label: ({ children, ...props }) => <label {...props}>{children}</label>,
}));

class MockFileReader {
  readAsDataURL() {
    this.result = 'data:image/png;base64,AAA=';
    this.onloadend?.({ target: { result: 'data:image/png;base64,AAA=' } });
  }
}

describe('AccountSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.FileReader = MockFileReader;
  });

  it('renders user details and computes initials', () => {
    render(
      <AccountSection
        user={{
          first_name: 'Ada',
          last_name: 'Lovelace',
          created_at: '2024-01-15T00:00:00.000Z',
          timezone: 'UTC',
        }}
      />
    );

    expect(screen.getByText('Profile Information')).toBeInTheDocument();
    expect(screen.getByTestId('avatar-fallback')).toHaveTextContent('AL');
    expect(screen.getByText('Account Details')).toBeInTheDocument();
  });

  it('shows default values when user properties are missing', () => {
    render(<AccountSection user={{}} />);

    expect(screen.getByText('January 15, 2024')).toBeInTheDocument();
    expect(screen.getByText('UTC-5 (EST)')).toBeInTheDocument();
    expect(screen.getByText('Today at 9:45 AM')).toBeInTheDocument();
  });

  it('validates avatar upload file type', () => {
    render(<AccountSection user={{ firstName: 'A', lastName: 'B' }} />);

    const input = document.getElementById('avatar-upload');
    const invalidFile = new File(['x'], 'avatar.pdf', { type: 'application/pdf' });

    fireEvent.change(input, { target: { files: [invalidFile] } });

    expect(screen.getByText('Please upload a JPG, PNG, or GIF file')).toBeInTheDocument();
  });

  it('validates avatar upload file size', () => {
    render(<AccountSection user={{}} />);

    const input = document.getElementById('avatar-upload');
    const largeFile = new File([new Uint8Array(900000)], 'avatar.png', { type: 'image/png' });

    fireEvent.change(input, { target: { files: [largeFile] } });

    expect(screen.getByText('File size must be less than 800KB')).toBeInTheDocument();
  });

  it('accepts valid avatar upload and updates preview', async () => {
    render(<AccountSection user={{ first_name: 'Ada', last_name: 'Lovelace' }} />);

    const input = document.getElementById('avatar-upload');
    const validFile = new File(['img'], 'avatar.png', { type: 'image/png' });

    fireEvent.change(input, { target: { files: [validFile] } });

    await waitFor(() => {
      const preview = document.querySelector('[style*="background-image"]');
      expect(preview).toBeInTheDocument();
    });

    expect(screen.queryByText('Please upload a JPG, PNG, or GIF file')).not.toBeInTheDocument();
    expect(screen.queryByText('File size must be less than 800KB')).not.toBeInTheDocument();
  });
});
