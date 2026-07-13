import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SectionCard } from '../SectionCard';

const mocks = vi.hoisted(() => ({}));

vi.mock('@/components/ui/card', () => ({
  Card: ({ children, className }) => (
    <div data-testid="card" className={className}>
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/flex', () => ({
  default: ({ children, className }) => <div className={className}>{children}</div>,
}));

vi.mock('@/components/ui/text', () => ({
  default: ({ children }) => <p>{children}</p>,
}));

vi.mock('@/components/ui/title', () => ({
  Title: ({ children }) => <h6>{children}</h6>,
}));

function MockIcon() {
  return <svg data-testid="section-card-icon" />;
}

describe('SectionCard', () => {
  it('renders the title', () => {
    render(
      <SectionCard icon={MockIcon} title="Insurer Details" subtitle="Manage policy info">
        <span>children</span>
      </SectionCard>
    );
    expect(screen.getByText('Insurer Details')).toBeInTheDocument();
  });

  it('renders the subtitle', () => {
    render(
      <SectionCard icon={MockIcon} title="Insurer Details" subtitle="Manage policy info">
        <span>children</span>
      </SectionCard>
    );
    expect(screen.getByText('Manage policy info')).toBeInTheDocument();
  });

  it('renders the icon', () => {
    render(
      <SectionCard icon={MockIcon} title="Title" subtitle="Sub">
        <span>content</span>
      </SectionCard>
    );
    expect(screen.getByTestId('section-card-icon')).toBeInTheDocument();
  });

  it('renders children in the body', () => {
    render(
      <SectionCard icon={MockIcon} title="Title" subtitle="Sub">
        <span data-testid="card-body">Body Content</span>
      </SectionCard>
    );
    expect(screen.getByTestId('card-body')).toBeInTheDocument();
  });

  it('renders the action slot when provided', () => {
    render(
      <SectionCard
        icon={MockIcon}
        title="Title"
        subtitle="Sub"
        action={<button data-testid="action-btn">Edit</button>}
      >
        <span>content</span>
      </SectionCard>
    );
    expect(screen.getByTestId('action-btn')).toBeInTheDocument();
  });

  it('renders without action slot when not provided', () => {
    render(
      <SectionCard icon={MockIcon} title="Title" subtitle="Sub">
        <span>content</span>
      </SectionCard>
    );
    expect(screen.queryByTestId('action-btn')).not.toBeInTheDocument();
  });
});
