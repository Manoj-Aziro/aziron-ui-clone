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

  it('reads camelCase createdAt and createdByName fallbacks', () => {
    const entries = buildProjectTimelineEntries({
      currentProject: {
        id: 'proj-2',
        createdAt: '2026-04-01T00:00:00Z',
        createdByName: 'CamelUser',
      },
      documents: [],
      authUserName: 'Ada',
      projectId: 'proj-2',
    });

    expect(getProjectCreatedTimestamp({ createdAt: '2026-04-01T00:00:00Z' })).toBe(
      '2026-04-01T00:00:00Z'
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      userName: 'CamelUser',
      changeType: 'created_manual',
    });
  });

  it('falls back through created_by, createdBy, authUserName, then System for project creator', () => {
    const createdByEntry = buildProjectTimelineEntries({
      currentProject: { created_at: '2026-01-01T00:00:00Z', created_by: 'SnakeCreator' },
      documents: [],
      authUserName: 'Ada',
      projectId: 'p',
    });
    expect(createdByEntry[0].userName).toBe('SnakeCreator');

    const camelByEntry = buildProjectTimelineEntries({
      currentProject: { created_at: '2026-01-01T00:00:00Z', createdBy: 'CamelCreator' },
      documents: [],
      authUserName: 'Ada',
      projectId: 'p',
    });
    expect(camelByEntry[0].userName).toBe('CamelCreator');

    const authEntry = buildProjectTimelineEntries({
      currentProject: { created_at: '2026-01-01T00:00:00Z' },
      documents: [],
      authUserName: 'AuthFallback',
      projectId: 'p',
    });
    expect(authEntry[0].userName).toBe('AuthFallback');

    const systemEntry = buildProjectTimelineEntries({
      currentProject: { created_at: '2026-01-01T00:00:00Z' },
      documents: [],
      authUserName: undefined,
      projectId: 'p',
    });
    expect(systemEntry[0].userName).toBe('System');
  });

  it('handles null currentProject and System fallback when no auth name', () => {
    const entries = buildProjectTimelineEntries({
      currentProject: null,
      documents: [],
      authUserName: undefined,
      projectId: 'p',
    });
    expect(getProjectCreatedTimestamp(null)).toBeNull();
    expect(getProjectCreatedTimestamp(undefined)).toBeNull();
    expect(entries).toHaveLength(0);
  });

  it('builds document entries with camelCase fields and version', () => {
    const entries = buildProjectTimelineEntries({
      currentProject: null,
      documents: [
        {
          id: 'd2',
          documentType: 'MSA',
          fileName: 'msa.pdf',
          createdAt: '2026-05-01T00:00:00Z',
          createdByName: 'DocCamel',
          version: 3,
        },
      ],
      authUserName: 'Ada',
      projectId: 'p',
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: 'doc-d2',
      summary: 'Uploaded MSA',
      version: 3,
      userName: 'DocCamel',
      documentRef: { type: 'MSA', fileName: 'msa.pdf' },
    });
  });

  it('falls back document username through uploaded_by_name, uploadedByName, created_by, createdBy, auth, System', () => {
    const make = (docOverrides, authUserName) =>
      buildProjectTimelineEntries({
        currentProject: null,
        documents: [{ id: 'x', created_at: '2026-01-01T00:00:00Z', ...docOverrides }],
        authUserName,
        projectId: 'p',
      })[0];

    expect(make({ uploaded_by_name: 'UploadSnake' }, 'Ada').userName).toBe('UploadSnake');
    expect(make({ uploadedByName: 'UploadCamel' }, 'Ada').userName).toBe('UploadCamel');
    expect(make({ created_by: 'CreatedSnake' }, 'Ada').userName).toBe('CreatedSnake');
    expect(make({ createdBy: 'CreatedCamel' }, 'Ada').userName).toBe('CreatedCamel');
    expect(make({}, 'AuthDoc').userName).toBe('AuthDoc');
    expect(make({}, undefined).userName).toBe('System');
  });

  it('uses defaults for missing document type, file name, timestamp and version', () => {
    const entries = buildProjectTimelineEntries({
      currentProject: null,
      documents: [{ id: 'bare' }],
      authUserName: 'Ada',
      projectId: 'p',
    });
    expect(entries[0]).toMatchObject({
      summary: 'Uploaded document',
      version: null,
      documentRef: { type: 'document', fileName: 'Unknown file' },
    });
    expect(typeof entries[0].timestamp).toBe('string');
  });

  it('falls back to updated_at / updatedAt for document timestamp', () => {
    const updatedSnake = buildProjectTimelineEntries({
      currentProject: null,
      documents: [{ id: 'u1', updated_at: '2026-06-01T00:00:00Z' }],
      authUserName: 'Ada',
      projectId: 'p',
    });
    expect(updatedSnake[0].timestamp).toBe('2026-06-01T00:00:00Z');

    const updatedCamel = buildProjectTimelineEntries({
      currentProject: null,
      documents: [{ id: 'u2', updatedAt: '2026-07-01T00:00:00Z' }],
      authUserName: 'Ada',
      projectId: 'p',
    });
    expect(updatedCamel[0].timestamp).toBe('2026-07-01T00:00:00Z');
  });
});
