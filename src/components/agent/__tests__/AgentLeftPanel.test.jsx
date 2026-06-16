import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import AgentLeftPanel from '../AgentLeftPanel';

describe('AgentLeftPanel', () => {
  it('renders the agent name in the coming-soon placeholder', () => {
    render(<AgentLeftPanel agent={{ name: 'My Agent' }} />);
    expect(screen.getByText(/My Agent panel — coming soon/)).toBeInTheDocument();
  });

  it('renders without an agent (undefined name) without throwing', () => {
    render(<AgentLeftPanel />);
    expect(screen.getByText(/panel — coming soon/)).toBeInTheDocument();
  });
});
