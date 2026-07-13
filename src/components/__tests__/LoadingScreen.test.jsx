import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { LoadingScreen } from '../LoadingScreen';

// Stub the Spinner so rendering stays simple in jsdom
vi.mock('@/components/ui/spinner', () => ({
  Spinner: ({ size }) => (
    <div data-testid="spinner" data-size={size} aria-label="loading spinner" />
  ),
}));

describe('LoadingScreen', () => {
  describe('default props', () => {
    it('renders the default "Loading..." message', () => {
      render(<LoadingScreen />);
      expect(screen.getByText('Loading...')).toBeInTheDocument();
    });

    it('renders a spinner', () => {
      render(<LoadingScreen />);
      expect(screen.getByTestId('spinner')).toBeInTheDocument();
    });

    it('passes size={30} to the spinner', () => {
      render(<LoadingScreen />);
      expect(screen.getByTestId('spinner')).toHaveAttribute('data-size', '30');
    });
  });

  describe('custom message', () => {
    it('renders a custom message when the message prop is supplied', () => {
      render(<LoadingScreen message="Fetching your data…" />);
      expect(screen.getByText('Fetching your data…')).toBeInTheDocument();
    });

    it('does not show the default message when a custom one is provided', () => {
      render(<LoadingScreen message="Please wait" />);
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
    });
  });

  describe('className forwarding', () => {
    it('applies a custom className to the wrapper', () => {
      const { container } = render(<LoadingScreen className="my-loader" />);
      expect(container.firstChild).toHaveClass('my-loader');
    });

    it('retains default layout classes alongside the custom className', () => {
      const { container } = render(<LoadingScreen className="custom-class" />);
      expect(container.firstChild).toHaveClass('flex');
      expect(container.firstChild).toHaveClass('custom-class');
    });
  });

  describe('extra props', () => {
    it('spreads additional props onto the container element', () => {
      render(<LoadingScreen data-testid="loading-wrapper" />);
      expect(screen.getByTestId('loading-wrapper')).toBeInTheDocument();
    });

    it('forwards aria attributes', () => {
      render(<LoadingScreen aria-label="Application loading" />);
      expect(screen.getByLabelText('Application loading')).toBeInTheDocument();
    });
  });
});
