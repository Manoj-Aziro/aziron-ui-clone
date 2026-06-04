import { describe, expect, it } from 'vitest';

import { buildProjectTimelineEntries, getProjectCreatedTimestamp } from '../projectTimelineEntries';

describe('project timeline entries', () => {
  it('does not synthesize project creation from start_date', () => {
    const entries = buildProjectTimelineEntries({
      currentProject: {
        id: 'proj-1',
        start_date: '2026-01-01T00:00:00Z',
      },
      documents: [
        {
          id: 'doc-1',
          document_type: 'SOW',
          file_name: 'sow.pdf',
          created_at: '2026-02-01T00:00:00Z',
        },
      ],
      authUserName: 'Ada',
      projectId: 'proj-1',
    });

    expect(getProjectCreatedTimestamp({ start_date: '2026-01-01T00:00:00Z' })).toBeNull();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: 'doc-doc-1',
      changeType: 'document_uploaded',
      timestamp: '2026-02-01T00:00:00Z',
    });
  });

  it('includes project creation only when a real created timestamp is present', () => {
    const entries = buildProjectTimelineEntries({
      currentProject: {
        id: 'proj-1',
        created_at: '2026-03-01T00:00:00Z',
        start_date: '2026-01-01T00:00:00Z',
        created_by_name: 'Grace',
      },
      documents: [
        {
          id: 'doc-1',
          document_type: 'SOW',
          file_name: 'sow.pdf',
          created_at: '2026-02-01T00:00:00Z',
        },
      ],
      authUserName: 'Ada',
      projectId: 'proj-1',
    });

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      id: 'project-created-proj-1',
      userName: 'Grace',
      changeType: 'created_manual',
      summary: 'Project created',
      timestamp: '2026-03-01T00:00:00Z',
    });
    expect(entries[1]).toMatchObject({
      id: 'doc-doc-1',
      changeType: 'document_uploaded',
      timestamp: '2026-02-01T00:00:00Z',
    });
  });
});
