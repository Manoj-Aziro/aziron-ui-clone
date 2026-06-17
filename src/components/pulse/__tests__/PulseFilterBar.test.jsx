import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PulseFilterBar from '@/components/pulse/PulseFilterBar';
import { emptyFilters } from '@/lib/pulse/filters';

function FilterHarness() {
  const [filters, setFilters] = useState(() => emptyFilters());
  return (
    <PulseFilterBar
      filters={filters}
      setFilters={setFilters}
      repoOptions={[
        { value: 'MsysTechnologiesllc/Aziron', label: 'MsysTechnologiesllc/Aziron' },
        { value: 'MsysTechnologiesllc/aziron-ui', label: 'MsysTechnologiesllc/aziron-ui' },
        { value: 'MsysTechnologiesllc/frr', label: 'MsysTechnologiesllc/frr' },
      ]}
      view="board"
      onViewChange={vi.fn()}
      shown={200}
      total={200}
    />
  );
}

describe('PulseFilterBar', () => {
  it('shows all repo checkboxes as selected when the empty repo filter means all repos', () => {
    render(<FilterHarness />);

    fireEvent.click(screen.getByRole('button', { name: /all repositories/i }));

    expect(screen.getByText('All 3 repos included')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MsysTechnologiesllc/Aziron' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: 'MsysTechnologiesllc/aziron-ui' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: 'MsysTechnologiesllc/frr' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    fireEvent.click(screen.getByRole('button', { name: 'MsysTechnologiesllc/frr' }));

    expect(screen.getByText('2 of 3 repos selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MsysTechnologiesllc/frr' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });
});
