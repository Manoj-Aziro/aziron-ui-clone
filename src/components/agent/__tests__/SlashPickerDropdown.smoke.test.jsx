import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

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
