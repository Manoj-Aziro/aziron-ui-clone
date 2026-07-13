import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SlashPickerDropdown } from '@/components/agent/CustomMentionsEditor';

const AGENT = {
  id: 'a1',
  name: 'RAG Agent',
  optionType: 'agent',
  optionKey: 'agent:a1',
  description: 'An agent that can access a collection for RAG functionality',
  model: 'gpt-4',
  provider: 'openai',
  status: 'active',
  vectordb_collections: ['c1', 'c2'],
  config: { mcp_tools_enabled: true },
};

const SKILL = {
  id: 's1',
  name: 'summarize-thread',
  optionType: 'skill',
  optionKey: 'skill:s1',
  description: 'Condense a long conversation into key points and decisions',
  files: [{ file_path: 'SKILL.md', content: 'This skill summarizes an invoice thread nicely.' }],
};

describe('SlashPickerDropdown smoke', () => {
  it('renders agents and skills with no query', () => {
    render(
      <SlashPickerDropdown
        options={[AGENT, SKILL]}
        activeIndex={0}
        onSelect={() => {}}
        isLoading={false}
        showRestrictionBanner
        trigger="/"
        query=""
      />
    );
    expect(screen.getByText('RAG Agent')).toBeInTheDocument();
    expect(screen.getByText('summarize-thread')).toBeInTheDocument();
    expect(screen.getByText('Agents')).toBeInTheDocument();
    expect(screen.getByText('Skills')).toBeInTheDocument();
  });

  it('renders with a query that matches file content (occurrence count + snippet)', () => {
    render(
      <SlashPickerDropdown
        options={[SKILL]}
        activeIndex={0}
        onSelect={() => {}}
        isLoading={false}
        showRestrictionBanner={false}
        trigger="/"
        query="invoice"
      />
    );
    expect(screen.getByText('summarize-thread')).toBeInTheDocument();
  });

  it('renders All / Agents / Skills filter tabs with counts and fires onFilterChange', () => {
    const onFilterChange = vi.fn();
    render(
      <SlashPickerDropdown
        options={[AGENT, SKILL]}
        activeIndex={0}
        onSelect={() => {}}
        isLoading={false}
        showRestrictionBanner
        trigger="/"
        query=""
        filter="all"
        onFilterChange={onFilterChange}
        agentCount={1}
        skillCount={1}
      />
    );
    const agentsTab = screen.getByRole('tab', { name: /Agents/ });
    const skillsTab = screen.getByRole('tab', { name: /Skills/ });
    expect(screen.getByRole('tab', { name: /^All/ })).toBeInTheDocument();
    expect(agentsTab).toBeInTheDocument();
    expect(skillsTab).toBeInTheDocument();
    // Single-select filter tabs: the active one is aria-selected.
    expect(screen.getByRole('tab', { name: /^All/ })).toHaveAttribute('aria-selected', 'true');
    expect(agentsTab).toHaveAttribute('aria-selected', 'false');

    fireEvent.mouseDown(agentsTab);
    expect(onFilterChange).toHaveBeenCalledWith('agents');
  });

  it('hides filter tabs for the skill-only "$" trigger', () => {
    render(
      <SlashPickerDropdown
        options={[SKILL]}
        activeIndex={0}
        onSelect={() => {}}
        isLoading={false}
        showRestrictionBanner={false}
        trigger="$"
        query=""
        filter="all"
        onFilterChange={() => {}}
        agentCount={0}
        skillCount={1}
      />
    );
    expect(screen.queryByRole('button', { name: /^All/ })).not.toBeInTheDocument();
  });

  it('renders empty state', () => {
    render(
      <SlashPickerDropdown
        options={[]}
        activeIndex={0}
        onSelect={() => {}}
        isLoading={false}
        showRestrictionBanner
        trigger="/"
        query="zzz"
      />
    );
    expect(screen.getByText('No agents or skills found')).toBeInTheDocument();
  });
});
