import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { NavWorkspaces } from '../nav-workspaces';

describe('NavWorkspaces', () => {
  it('renders workspace entries and fallback more button', () => {
    render(
      <NavWorkspaces
        workspaces={[
          {
            name: 'Platform',
            emoji: '🧭',
            pages: [
              { name: 'Overview', emoji: '📌' },
              { name: 'Roadmap', emoji: '🗺️' },
            ],
          },
        ]}
      />
    );

    expect(screen.getByText('Workspaces')).toBeInTheDocument();
    expect(screen.getByText('Platform')).toBeInTheDocument();
    expect(screen.getByText('More')).toBeInTheDocument();
  });
});
