import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload, Paperclip, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { DOC_ICONS } from '../common/data';
import { SectionCard } from './SectionCard';
import { fetchDocuments, updateDocuments } from './api-documents';

const DOCS_QUERY_KEY = ['documents'];

export function DocumentsSection() {
  const queryClient = useQueryClient();
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(null);
  const fileRef = useRef();

  const {
    data: docs,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: DOCS_QUERY_KEY,
    queryFn: fetchDocuments,
  });

  const mutation = useMutation({
    mutationFn: updateDocuments,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DOCS_QUERY_KEY });
    },
  });

  const handleFiles = (files) => {
    if (!docs) return;
    const maxId = docs.reduce((m, d) => Math.max(m, d.id), 0);
    let idCounter = maxId;

    const fileList = Array.from(files);
    const newDocs = fileList.map((file) => {
      idCounter += 1;
      return {
        id: idCounter,
        name: file.name,
        type: 'Other',
        size:
          file.size > 1048576
            ? `${(file.size / 1048576).toFixed(1)} MB`
            : `${Math.round(file.size / 1024)} KB`,
        date: new Date().toISOString().split('T')[0],
        status: 'pending',
      };
    });

    setUploading(
      fileList.length > 1 ? `${fileList.length} files` : fileList[0]?.name
    );

    setTimeout(() => {
      const currentDocs = queryClient.getQueryData(DOCS_QUERY_KEY) ?? [];
      const updated = [...currentDocs, ...newDocs];
      mutation.mutate(updated);
      setUploading(null);
    }, 900);
  };

  const removeDoc = (id) => {
    if (!docs) return;
    const updated = docs.filter((doc) => doc.id !== id);
    mutation.mutate(updated);
  };

  return (
    <SectionCard
      id="section-documents"
      icon={Upload}
      title="Supporting Documents"
      subtitle="Policy documents, SLAs, enrollment forms, and claims guides"
    >
      {isError && (
        <div className="flex flex-col items-center justify-center py-10 gap-2">
          <p className="text-sm text-destructive">
            {error?.message || 'Failed to load documents.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="h-8 px-3 rounded-xl text-xs font-medium text-muted-foreground border border-border hover:bg-muted transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {!isError && (
        <>
          {/* Drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            onClick={() => fileRef.current?.click()}
            className={cn(
              'relative flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-5 mb-4 cursor-pointer transition-all',
              dragging
                ? 'border-primary bg-primary/5 scale-[1.01]'
                : 'border-border hover:border-primary/50 hover:bg-muted/30'
            )}
          >
            <input
              ref={fileRef}
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.png,.jpg"
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
            <div
              className={cn(
                'size-12 rounded-2xl flex items-center justify-center transition-colors',
                dragging ? 'bg-primary/15' : 'bg-muted'
              )}
            >
              <Upload size={22} className={dragging ? 'text-primary' : 'text-muted-foreground'} />
            </div>
            <div className="text-center">
              <p className="text-sm font-semibold text-foreground">
                {dragging ? 'Drop files here' : 'Upload documents'}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Drag & drop or click · PDF, DOC, DOCX, PNG, JPG · max 20 MB each
              </p>
            </div>
            {uploading && (
              <div className="absolute inset-0 rounded-2xl bg-background/80 flex items-center justify-center gap-2">
                <div className="size-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <span className="text-xs text-foreground">Uploading {uploading}…</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            {isLoading &&
              Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 p-3 rounded-xl border border-border"
                >
                  <Skeleton className="size-9 rounded-xl bg-secondary" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3 w-1/2 rounded-md bg-secondary" />
                    <Skeleton className="h-2.5 w-1/3 rounded-md bg-secondary" />
                  </div>
                  <Skeleton className="h-5 w-16 rounded-full bg-secondary" />
                </div>
              ))}

            {docs?.map((doc) => {
              const Icon = DOC_ICONS[doc.type] ?? Paperclip;
              return (
                <div
                  key={doc.id}
                  className="flex items-center gap-3 p-3 rounded-xl border border-border hover:bg-muted/20 transition-colors group"
                >
                  <div className="size-9 rounded-xl bg-primary/8 flex items-center justify-center flex-shrink-0">
                    <Icon size={16} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">{doc.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[11px] text-muted-foreground">{doc.type}</span>
                      <span className="text-[11px] text-muted-foreground">·</span>
                      <span className="text-[11px] text-muted-foreground">{doc.size}</span>
                      <span className="text-[11px] text-muted-foreground">·</span>
                      <span className="text-[11px] text-muted-foreground">{doc.date}</span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-full text-[10px] font-semibold border flex-shrink-0',
                      doc.status === 'verified'
                        ? 'bg-success/10 text-success border-success/25'
                        : 'bg-warning/10 text-warning border-warning/25'
                    )}
                  >
                    {doc.status === 'verified' ? 'Verified' : 'Needs review'}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeDoc(doc.id)}
                    aria-label={`Remove ${doc.name}`}
                    className="size-7 rounded-lg bg-muted text-muted-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-destructive/10 hover:text-destructive transition-all flex-shrink-0"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </SectionCard>
  );
}
