import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import SupportSection from '../SupportSection';

const mocks = vi.hoisted(() => ({
  setTheme: vi.fn(),
}));

vi.mock('next-themes', () => ({
  useTheme: () => ({
    theme: 'light',
    setTheme: mocks.setTheme,
    systemTheme: 'dark',
  }),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardHeader: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardTitle: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardDescription: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardContent: ({ children, ...props }) => <div {...props}>{children}</div>,
  CardFooter: ({ children, ...props }) => <div {...props}>{children}</div>,
}));

vi.mock('../ui/button', () => ({
  Button: ({ children, ...props }) => <button {...props}>{children}</button>,
}));

describe('SupportSection', () => {
  it('renders support section title and description', async () => {
    render(<SupportSection />);

    await waitFor(() => {
      expect(screen.getAllByText('Support').length).toBeGreaterThan(0);
      expect(screen.getByText('Manage your support settings and preferences.')).toBeInTheDocument();
    });
  });

  it('renders support cards with expected actions', async () => {
    render(<SupportSection />);

    await waitFor(() => {
      expect(screen.getByText('Documentation')).toBeInTheDocument();
      expect(screen.getByText('Tutorials')).toBeInTheDocument();
      expect(screen.getByText('Browse Docs')).toBeInTheDocument();
      expect(screen.getByText('Watch Now')).toBeInTheDocument();
      expect(screen.getByText('Contact Us')).toBeInTheDocument();
    });
  });
});
