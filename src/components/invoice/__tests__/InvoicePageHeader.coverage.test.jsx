import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { InvoicePageHeader } from '../InvoicePageHeader';

function renderHeader(props) {
  return render(
    <MemoryRouter>
      <InvoicePageHeader {...props} />
    </MemoryRouter>
  );
}

describe('InvoicePageHeader (coverage)', () => {
  it('renders only the title when optional props are omitted', () => {
    renderHeader({ title: 'Just Title' });

    // Heading is always rendered via the data-testid.
    const heading = screen.getByTestId('invoice-page-heading');
    expect(heading).toBeInTheDocument();
    expect(heading).toHaveTextContent('Just Title');
    expect(heading.tagName).toBe('H1');

    // backHref omitted -> no back link rendered.
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    // description omitted -> no muted paragraph rendered.
    expect(screen.queryByText(/manage/i)).not.toBeInTheDocument();

    // actions omitted (defaults to null) -> no extra buttons.
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders the back link using the default backLabel when backHref is set without backLabel', () => {
    renderHeader({ title: 'With Default Back', backHref: '/invoices' });

    const link = screen.getByRole('link', { name: /back/i });
    expect(link).toHaveAttribute('href', '/invoices');
    // Default backLabel is "Back".
    expect(link).toHaveTextContent('Back');
  });

  it('renders a custom backLabel when provided alongside backHref', () => {
    renderHeader({
      title: 'Custom Back',
      backHref: '/invoice-reports',
      backLabel: 'Return to reports',
    });

    const link = screen.getByRole('link', { name: /return to reports/i });
    expect(link).toHaveAttribute('href', '/invoice-reports');
  });

  it('does not render a back link when backHref is an empty string (falsy branch)', () => {
    renderHeader({ title: 'No Back', backHref: '' });

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('renders the description node when provided', () => {
    renderHeader({
      title: 'Has Description',
      description: 'A helpful description',
    });

    const desc = screen.getByText('A helpful description');
    expect(desc).toBeInTheDocument();
    expect(desc.tagName).toBe('P');
    expect(desc).toHaveClass('text-muted-foreground');
  });

  it('supports a React node as the description', () => {
    renderHeader({
      title: 'Node Description',
      description: <span data-testid="custom-desc">Rich description</span>,
    });

    expect(screen.getByTestId('custom-desc')).toHaveTextContent('Rich description');
  });

  it('renders the actions block when actions are provided', () => {
    renderHeader({
      title: 'With Actions',
      actions: (
        <>
          <button type="button">Primary action</button>
          <button type="button">Secondary action</button>
        </>
      ),
    });

    expect(screen.getByRole('button', { name: 'Primary action' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Secondary action' })).toBeInTheDocument();
  });

  it('renders all optional regions together (back link, description, actions)', () => {
    renderHeader({
      title: 'Full Header',
      description: 'Everything rendered',
      backHref: '/back-target',
      backLabel: 'Go back',
      actions: <button type="button">Do thing</button>,
    });

    expect(screen.getByTestId('invoice-page-heading')).toHaveTextContent('Full Header');
    expect(screen.getByText('Everything rendered')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /go back/i })).toHaveAttribute('href', '/back-target');
    expect(screen.getByRole('button', { name: 'Do thing' })).toBeInTheDocument();
  });

  it('renders inside a header landmark element', () => {
    const { container } = renderHeader({ title: 'Landmark' });
    const header = container.querySelector('header');
    expect(header).toBeInTheDocument();
    expect(header).toHaveClass('space-y-4');
  });
});
