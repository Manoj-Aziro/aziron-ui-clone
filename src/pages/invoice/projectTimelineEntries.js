export const getProjectCreatedTimestamp = (project) =>
  project?.created_at ?? project?.createdAt ?? null;

export function buildProjectTimelineEntries({
  currentProject,
  documents,
  authUserName,
  projectId,
}) {
  const projectCreatedAt = getProjectCreatedTimestamp(currentProject);
  const createdBy =
    currentProject?.created_by_name ??
    currentProject?.createdByName ??
    currentProject?.created_by ??
    currentProject?.createdBy ??
    authUserName ??
    'System';

  const createdEntry = projectCreatedAt
    ? [
        {
          id: `project-created-${projectId}`,
          projectId: String(projectId),
          userName: String(createdBy),
          timestamp: projectCreatedAt,
          changeType: 'created_manual',
          summary: 'Project created',
          version: null,
          changes: [],
        },
      ]
    : [];

  const documentEntries = documents.map((doc) => {
    const documentType = doc.document_type ?? doc.documentType ?? 'document';
    const fileName = doc.file_name ?? doc.fileName ?? 'Unknown file';
    const timestamp =
      doc.created_at ??
      doc.createdAt ??
      doc.updated_at ??
      doc.updatedAt ??
      new Date().toISOString();
    const userName =
      doc.created_by_name ??
      doc.createdByName ??
      doc.uploaded_by_name ??
      doc.uploadedByName ??
      doc.created_by ??
      doc.createdBy ??
      authUserName ??
      'System';

    return {
      id: `doc-${doc.id}`,
      projectId: String(projectId),
      userName: String(userName),
      timestamp,
      changeType: 'document_uploaded',
      summary: `Uploaded ${documentType}`,
      version: doc.version ?? null,
      documentRef: {
        type: documentType,
        fileName,
      },
      changes: [],
    };
  });

  return [...createdEntry, ...documentEntries].sort(
    (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)
  );
}
