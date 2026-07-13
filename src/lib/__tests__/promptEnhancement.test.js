import { describe, expect, it } from 'vitest';

import { attachmentContextPart, composeEnhancePayload } from '@/lib/promptEnhancement';

describe('attachmentContextPart', () => {
  it('returns {} when nothing is attached', () => {
    expect(attachmentContextPart()).toEqual({});
    expect(attachmentContextPart({ agent: null, skills: [] })).toEqual({});
    expect(attachmentContextPart({ agent: {}, skills: [{}] })).toEqual({});
  });

  it('includes the agent name and description', () => {
    const part = attachmentContextPart({
      agent: { name: 'Research Analyst', description: 'Deep-dives topics' },
    });
    expect(part.enhancement_context).toContain('Selected agent context: Research Analyst');
    expect(part.enhancement_context).toContain('Deep-dives topics');
  });

  it('includes the agent system prompt when present', () => {
    const part = attachmentContextPart({
      agent: { name: 'Agent', description: 'desc', config: { system_prompt: 'Be helpful.' } },
    });
    expect(part.enhancement_context).toContain('Selected agent context: Agent, desc, Be helpful.');
  });

  it('lists selected skills with description and category', () => {
    const part = attachmentContextPart({
      skills: [
        { name: 'summarize-thread', description: 'Condense a conversation', category: 'Writing' },
        { name: 'pdf-extract' },
      ],
    });
    expect(part.enhancement_context).toContain('Selected skill(s) context:');
    expect(part.enhancement_context).toContain(
      'summarize-thread, Condense a conversation, Writing'
    );
    expect(part.enhancement_context).toContain('pdf-extract');
  });

  it('composes into the enhancement payload without disturbing other parts', () => {
    const merged = composeEnhancePayload(
      { model: 'gpt-4' },
      attachmentContextPart({ agent: { name: 'Agent One' } })
    );
    expect(merged.model).toBe('gpt-4');
    expect(merged.enhancement_context).toContain('Agent One');
  });
});
