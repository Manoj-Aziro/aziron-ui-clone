import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

import { SectionStatus, SummaryRows, OverviewTile, MemberCoverageCard } from '../common';

describe('insurance-enrollment common components', () => {
  it('SectionStatus renders the Complete badge', () => {
    render(<SectionStatus />);
    expect(screen.getByText('Complete')).toBeInTheDocument();
  });

  it('SummaryRows renders label/value pairs', () => {
    render(
      <SummaryRows
        rows={[
          ['Name', 'Jane'],
          ['Age', '30'],
        ]}
      />
    );
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByText('Jane')).toBeInTheDocument();
    expect(screen.getByText('Age')).toBeInTheDocument();
  });

  it('OverviewTile renders label, value and optional action', () => {
    render(<OverviewTile label="Premium" value="₹4,200" action={<span>act</span>} />);
    expect(screen.getByText('Premium')).toBeInTheDocument();
    expect(screen.getByText('₹4,200')).toBeInTheDocument();
    expect(screen.getByText('act')).toBeInTheDocument();
  });

  it('MemberCoverageCard collapsed shows name & relation, toggles on click', () => {
    const setIsExpanded = vi.fn();
    render(
      <MemberCoverageCard
        member={{ name: 'John Doe', relation: 'Father', dob: '1960-01-01', gender: 'Male' }}
        isExpanded={false}
        setIsExpanded={setIsExpanded}
      />
    );

    expect(screen.getByText('John Doe')).toBeInTheDocument();
    expect(screen.getByText('Father')).toBeInTheDocument();
    expect(screen.getByText('JD')).toBeInTheDocument();
    // Collapsed: detail rows not shown
    expect(screen.queryByText('Date of Birth')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button'));
    expect(setIsExpanded).toHaveBeenCalled();
  });

  it('MemberCoverageCard expanded shows detail rows (filtering dash values)', () => {
    render(
      <MemberCoverageCard
        member={{ name: 'Jane', relation: 'Mother', dob: '1965-02-02', gender: '-' }}
        isExpanded
        setIsExpanded={vi.fn()}
      />
    );

    expect(screen.getByText('Date of Birth')).toBeInTheDocument();
    // gender is '-' so it is filtered out
    expect(screen.queryByText('Gender')).not.toBeInTheDocument();
  });

  it('MemberCoverageCard expanded defaults missing dob/gender to dash (all rows filtered)', () => {
    render(
      <MemberCoverageCard
        member={{ name: 'No Details', relation: 'Father' }}
        isExpanded
        setIsExpanded={vi.fn()}
      />
    );

    // Both dob and gender fall back to '-' and are filtered out, so no detail rows render
    expect(screen.queryByText('Date of Birth')).not.toBeInTheDocument();
    expect(screen.queryByText('Gender')).not.toBeInTheDocument();
  });

  it('MemberCoverageCard toggles expansion through the real updater function', () => {
    function Wrapper() {
      const [expanded, setExpanded] = useState(false);
      return (
        <MemberCoverageCard
          member={{ name: 'Toggle Me', relation: 'Son', dob: '2010-01-01', gender: 'Male' }}
          isExpanded={expanded}
          setIsExpanded={setExpanded}
        />
      );
    }

    render(<Wrapper />);
    expect(screen.queryByText('Date of Birth')).not.toBeInTheDocument();

    // Click invokes the inner (prev) => !prev updater, expanding the card
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByText('Date of Birth')).toBeInTheDocument();

    // Click again collapses
    fireEvent.click(screen.getByRole('button'));
    expect(screen.queryByText('Date of Birth')).not.toBeInTheDocument();
  });
});
