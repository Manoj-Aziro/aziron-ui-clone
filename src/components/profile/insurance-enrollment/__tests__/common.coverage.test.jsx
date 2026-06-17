import { render, screen, fireEvent } from '@testing-library/react';
import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';

// Lightweight icon stubs so we can assert on them by test id.
// Render as <span> (not <svg>) so className is a plain string we can assert on.
vi.mock('lucide-react', () => ({
  ChevronRight: (props) => <span data-testid="chevron-right" className={props.className} />,
  CircleCheck: (props) => <span data-testid="circle-check" className={props.className} />,
}));

import {
  SectionStatus,
  SummaryRows,
  OverviewTile,
  MemberCoverageCard,
} from '../common';

describe('SectionStatus', () => {
  it('renders the Complete badge', () => {
    render(<SectionStatus />);
    expect(screen.getByText('Complete')).toBeInTheDocument();
  });
});

describe('SummaryRows', () => {
  it('renders one row per label/value pair', () => {
    const rows = [
      ['Name', 'Jane Doe'],
      ['Plan', 'Gold'],
    ];
    render(<SummaryRows rows={rows} />);
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('Plan')).toBeInTheDocument();
    expect(screen.getByText('Gold')).toBeInTheDocument();
  });

  it('renders nothing for an empty rows array', () => {
    const { container } = render(<SummaryRows rows={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('OverviewTile', () => {
  it('renders label, value, and the action node', () => {
    render(
      <OverviewTile
        label="Coverage"
        value="Active"
        action={<button type="button">Edit</button>}
      />,
    );
    expect(screen.getByText('Coverage')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
  });

  it('renders without an action node', () => {
    render(<OverviewTile label="Status" value="Pending" />);
    expect(screen.getByText('Status')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });
});

describe('MemberCoverageCard', () => {
  const baseMember = {
    name: 'John Smith',
    relation: 'Self',
    dob: '1990-01-01',
    gender: 'Male',
  };

  it('shows member name, relation, initials and the covered badge when collapsed', () => {
    const setIsExpanded = vi.fn();
    render(
      <MemberCoverageCard
        member={baseMember}
        isExpanded={false}
        setIsExpanded={setIsExpanded}
      />,
    );
    expect(screen.getByText('John Smith')).toBeInTheDocument();
    expect(screen.getByText('Self')).toBeInTheDocument();
    // initials of "John Smith" => "JS"
    expect(screen.getByText('JS')).toBeInTheDocument();
    expect(screen.getByText('Covered')).toBeInTheDocument();
    expect(screen.getByTestId('circle-check')).toBeInTheDocument();

    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    // Collapsed: detail rows are not rendered.
    expect(screen.queryByText('Date of Birth')).not.toBeInTheDocument();
    expect(screen.queryByText('Gender')).not.toBeInTheDocument();
    // chevron should not be rotated
    expect(screen.getByTestId('chevron-right').className).not.toContain('rotate-90');
  });

  it('renders detail rows and rotates the chevron when expanded', () => {
    const setIsExpanded = vi.fn();
    render(
      <MemberCoverageCard
        member={baseMember}
        isExpanded
        setIsExpanded={setIsExpanded}
      />,
    );
    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Date of Birth')).toBeInTheDocument();
    expect(screen.getByText('1990-01-01')).toBeInTheDocument();
    expect(screen.getByText('Gender')).toBeInTheDocument();
    expect(screen.getByText('Male')).toBeInTheDocument();
    expect(screen.getByTestId('chevron-right').className).toContain('rotate-90');
  });

  it('filters out detail rows whose value is missing (defaults to "-")', () => {
    const setIsExpanded = vi.fn();
    render(
      <MemberCoverageCard
        member={{ name: 'Amy', relation: 'Spouse' }}
        isExpanded
        setIsExpanded={setIsExpanded}
      />,
    );
    // Both dob and gender are undefined -> filtered out entirely.
    expect(screen.queryByText('Date of Birth')).not.toBeInTheDocument();
    expect(screen.queryByText('Gender')).not.toBeInTheDocument();
    // Single-name initials => "A"
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('toggles via the functional updater passed to setIsExpanded', () => {
    function Wrapper() {
      const [expanded, setExpanded] = useState(false);
      return (
        <MemberCoverageCard
          member={baseMember}
          isExpanded={expanded}
          setIsExpanded={setExpanded}
        />
      );
    }
    render(<Wrapper />);
    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Date of Birth')).toBeInTheDocument();

    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Date of Birth')).not.toBeInTheDocument();
  });
});
