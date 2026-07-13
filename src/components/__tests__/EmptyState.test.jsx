import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { EmptyState } from '../EmptyState';

describe('EmptyState', () => {
  describe('rendering — no optional props', () => {
    it('renders without crashing when no props are provided', () => {
      const { container } = render(<EmptyState />);
      expect(container.firstChild).toBeInTheDocument();
    });

    it('renders no image, no text, no button by default', () => {
      render(<EmptyState />);
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });

  describe('image', () => {
    it('renders image when image prop is provided', () => {
      render(<EmptyState image="/empty.svg" imageAlt="no data" />);
      expect(screen.getByRole('img', { name: 'no data' })).toBeInTheDocument();
    });

    it('uses the default imageAlt when imageAlt is not provided', () => {
      render(<EmptyState image="/empty.svg" />);
      expect(screen.getByRole('img', { name: 'empty-state' })).toBeInTheDocument();
    });

    it('does not render image when image prop is omitted', () => {
      render(<EmptyState title="Nothing here" />);
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
    });
  });

  describe('title and description', () => {
    it('renders the title when provided', () => {
      render(<EmptyState title="No results found" />);
      expect(screen.getByText('No results found')).toBeInTheDocument();
    });

    it('renders the description when provided', () => {
      render(<EmptyState description="Try adjusting your filters" />);
      expect(screen.getByText('Try adjusting your filters')).toBeInTheDocument();
    });

    it('renders both title and description together', () => {
      render(<EmptyState title="Empty inbox" description="You have no messages." />);
      expect(screen.getByText('Empty inbox')).toBeInTheDocument();
      expect(screen.getByText('You have no messages.')).toBeInTheDocument();
    });

    it('does not render any paragraphs when neither title nor description is provided', () => {
      const { container } = render(<EmptyState />);
      expect(container.querySelector('p')).not.toBeInTheDocument();
    });
  });

  describe('action button', () => {
    it('renders a button when both buttonLabel and onButtonClick are provided', () => {
      render(<EmptyState buttonLabel="Add Item" onButtonClick={vi.fn()} />);
      expect(screen.getByRole('button', { name: /add item/i })).toBeInTheDocument();
    });

    it('does NOT render a button when only buttonLabel is provided (missing handler)', () => {
      render(<EmptyState buttonLabel="Add Item" />);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('does NOT render a button when only onButtonClick is provided (missing label)', () => {
      render(<EmptyState onButtonClick={vi.fn()} />);
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('fires onButtonClick exactly once when button is clicked', async () => {
      const user = userEvent.setup();
      const handleClick = vi.fn();
      render(<EmptyState buttonLabel="Retry" onButtonClick={handleClick} />);

      await user.click(screen.getByRole('button', { name: /retry/i }));

      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it('renders the buttonIcon inside the button when provided', () => {
      const TestIcon = () => <svg data-testid="test-icon" />;
      render(<EmptyState buttonLabel="Upload" onButtonClick={vi.fn()} buttonIcon={TestIcon} />);
      expect(screen.getByTestId('test-icon')).toBeInTheDocument();
    });

    it('renders button label text even when buttonIcon is provided', () => {
      const TestIcon = () => <svg data-testid="btn-icon" />;
      render(
        <EmptyState buttonLabel="Upload files" onButtonClick={vi.fn()} buttonIcon={TestIcon} />
      );
      expect(screen.getByText('Upload files')).toBeInTheDocument();
    });

    it('does NOT render buttonIcon when buttonLabel or onButtonClick is missing', () => {
      const TestIcon = () => <svg data-testid="orphan-icon" />;
      render(<EmptyState buttonIcon={TestIcon} />);
      expect(screen.queryByTestId('orphan-icon')).not.toBeInTheDocument();
    });
  });

  describe('full composition', () => {
    it('renders all elements when all props are supplied', () => {
      const TestIcon = () => <svg data-testid="full-icon" />;
      render(
        <EmptyState
          image="/empty.png"
          imageAlt="empty state illustration"
          title="No agents yet"
          description="Create your first agent to get started."
          buttonLabel="Create Agent"
          onButtonClick={vi.fn()}
          buttonIcon={TestIcon}
        />
      );

      expect(screen.getByRole('img', { name: 'empty state illustration' })).toBeInTheDocument();
      expect(screen.getByText('No agents yet')).toBeInTheDocument();
      expect(screen.getByText('Create your first agent to get started.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /create agent/i })).toBeInTheDocument();
      expect(screen.getByTestId('full-icon')).toBeInTheDocument();
    });
  });
});
