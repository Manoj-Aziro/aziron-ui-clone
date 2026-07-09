import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import IncidentBoard from '../IncidentBoard';

const lanes = [
  {
    id: 'FORMING',
    label: 'Forming',
    dot: '#7C3AED',
    note: 'predictive — nobody paged yet',
    items: [],
  },
  {
    id: 'OPEN',
    label: 'Open',
    dot: '#DC2626',
    note: 'TTL extends per correlated event',
    items: [
      {
        id: 'INC-1',
        severity: 'critical',
        state: 'OPEN',
        title: 'orders-db saturation',
        service: 'orders-db',
        event_count: 42,
        suppressed_count: 99,
      },
    ],
  },
];

function renderBoard(theLanes) {
  return render(
    <MemoryRouter>
      <IncidentBoard lanes={theLanes} />
    </MemoryRouter>
  );
}

describe('IncidentBoard', () => {
  it('renders one column per lane with its label and note', () => {
    renderBoard(lanes);
    expect(screen.getByText('Forming')).toBeInTheDocument();
    expect(screen.getByText('Open')).toBeInTheDocument();
    expect(screen.getByText('predictive — nobody paged yet')).toBeInTheDocument();
    expect(screen.getByText('TTL extends per correlated event')).toBeInTheDocument();
  });

  it('renders the item count badge per lane', () => {
    renderBoard(lanes);
    expect(screen.getByText('0')).toBeInTheDocument(); // Forming lane count
    expect(screen.getByText('1')).toBeInTheDocument(); // Open lane count
  });

  it('renders a "None." placeholder for an empty lane', () => {
    renderBoard(lanes);
    expect(screen.getByText('None.')).toBeInTheDocument();
  });

  it('renders an IncidentCard for each item in a non-empty lane', () => {
    renderBoard(lanes);
    expect(screen.getByText('orders-db saturation')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/signal/incidents/INC-1');
  });

  it('renders nothing but headers/notes when every lane is empty', () => {
    renderBoard([{ id: 'RESOLVED', label: 'Resolved', dot: '#22C55E', note: 'done', items: [] }]);
    expect(screen.getByText('Resolved')).toBeInTheDocument();
    expect(screen.getByText('None.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
