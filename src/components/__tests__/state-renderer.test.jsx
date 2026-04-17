import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import StateRenderer from '../state-renderer';

// Provide minimal translations for the keys used inside StateRenderer / DefaultError
vi.mock('react-i18next', () => ({
  useTranslation: (_ns) => ({
    t: (key) => {
      const map = {
        'errors.somethingWentWrong': 'Something went wrong',
        'errors.retry': 'Retry',
      };
      return map[key] ?? key;
    },
  }),
}));

// Stub Spinner so LoadingScreen renders cleanly without SVG-related noise
vi.mock('@/components/ui/spinner', () => ({
  Spinner: () => <div data-testid="spinner" />,
}));

describe('StateRenderer', () => {
  describe('loading state (isLoading = true)', () => {
    it('renders the default LoadingScreen when isLoading is true', () => {
      render(
        <StateRenderer isLoading>
          <p>Content</p>
        </StateRenderer>
      );
      // Default LoadingScreen renders this message
      expect(screen.getByText('Loading...')).toBeInTheDocument();
      expect(screen.queryByText('Content')).not.toBeInTheDocument();
    });

    it('renders the custom loadingComponent instead of the default spinner', () => {
      render(
        <StateRenderer isLoading loadingComponent={<div data-testid="custom-loader" />}>
          <p>Content</p>
        </StateRenderer>
      );
      expect(screen.getByTestId('custom-loader')).toBeInTheDocument();
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
    });

    it('loading state takes priority over error state', () => {
      render(
        <StateRenderer isLoading error="Something failed">
          <p>Content</p>
        </StateRenderer>
      );
      expect(screen.getByText('Loading...')).toBeInTheDocument();
      expect(screen.queryByText('Something failed')).not.toBeInTheDocument();
    });

    it('loading state takes priority over empty state', () => {
      render(<StateRenderer isLoading emptyComponent={<div data-testid="empty-ui" />} />);
      expect(screen.getByText('Loading...')).toBeInTheDocument();
      expect(screen.queryByTestId('empty-ui')).not.toBeInTheDocument();
    });
  });

  describe('error state', () => {
    it('renders the string error message in the default error UI', () => {
      render(
        <StateRenderer error="Failed to load data">
          <p>Content</p>
        </StateRenderer>
      );
      expect(screen.getByText('Failed to load data')).toBeInTheDocument();
      expect(screen.queryByText('Content')).not.toBeInTheDocument();
    });

    it('renders the error object message in the default error UI', () => {
      render(
        <StateRenderer error={{ message: 'Network timeout' }}>
          <p>Content</p>
        </StateRenderer>
      );
      expect(screen.getByText('Network timeout')).toBeInTheDocument();
    });

    it('renders the i18n fallback when error is boolean true', () => {
      render(
        <StateRenderer error>
          <p>Content</p>
        </StateRenderer>
      );
      expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    });

    it('renders the i18n fallback when error is an object without a message', () => {
      render(
        <StateRenderer error={{ code: 404 }}>
          <p>Content</p>
        </StateRenderer>
      );
      expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    });

    it('does NOT show a retry button when onRetry is not provided', () => {
      render(
        <StateRenderer error="Oops">
          <p>Content</p>
        </StateRenderer>
      );
      expect(screen.queryByRole('button', { name: /retry/i })).not.toBeInTheDocument();
    });

    it('shows a retry button when onRetry is provided', () => {
      render(
        <StateRenderer error="Oops" onRetry={vi.fn()}>
          <p>Content</p>
        </StateRenderer>
      );
      expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
    });

    it('calls onRetry once when the retry button is clicked', async () => {
      const user = userEvent.setup();
      const onRetry = vi.fn();
      render(
        <StateRenderer error="Oops" onRetry={onRetry}>
          <p>Content</p>
        </StateRenderer>
      );
      await user.click(screen.getByRole('button', { name: /retry/i }));
      expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it('renders the custom errorComponent instead of the default error UI', () => {
      render(
        <StateRenderer error="Some error" errorComponent={<div data-testid="custom-error" />}>
          <p>Content</p>
        </StateRenderer>
      );
      expect(screen.getByTestId('custom-error')).toBeInTheDocument();
      expect(screen.queryByText('Some error')).not.toBeInTheDocument();
    });
  });

  describe('empty state', () => {
    it('renders nothing (null) when children is absent and emptyComponent is not provided', () => {
      const { container } = render(<StateRenderer />);
      expect(container).toBeEmptyDOMElement();
    });

    it('renders emptyComponent when no children are present', () => {
      render(<StateRenderer emptyComponent={<div data-testid="empty-ui">No data</div>} />);
      expect(screen.getByTestId('empty-ui')).toBeInTheDocument();
    });

    it('renders emptyComponent when children is explicitly null', () => {
      render(<StateRenderer emptyComponent={<div data-testid="empty-ui" />}>{null}</StateRenderer>);
      expect(screen.getByTestId('empty-ui')).toBeInTheDocument();
    });

    it('renders null (not emptyComponent) when no emptyComponent is given and children is null', () => {
      const { container } = render(<StateRenderer>{null}</StateRenderer>);
      expect(container).toBeEmptyDOMElement();
    });
  });

  describe('success state', () => {
    it('renders children when not loading and no error', () => {
      render(
        <StateRenderer>
          <p>Hello world</p>
        </StateRenderer>
      );
      expect(screen.getByText('Hello world')).toBeInTheDocument();
    });

    it('renders multiple children', () => {
      render(
        <StateRenderer>
          <p>First item</p>
          <p>Second item</p>
        </StateRenderer>
      );
      expect(screen.getByText('First item')).toBeInTheDocument();
      expect(screen.getByText('Second item')).toBeInTheDocument();
    });

    it('renders children even when emptyComponent is provided', () => {
      render(
        <StateRenderer emptyComponent={<div data-testid="empty-ui" />}>
          <p>Has content</p>
        </StateRenderer>
      );
      expect(screen.getByText('Has content')).toBeInTheDocument();
      expect(screen.queryByTestId('empty-ui')).not.toBeInTheDocument();
    });
  });
});
