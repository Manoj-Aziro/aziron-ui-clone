import { useRef, useState } from 'react';
import { Upload, Paperclip, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DEFAULT_DOCS, DOC_ICONS } from '../common/data';
import { SectionCard } from './SectionCard';

export function DocumentsSection() {
  const [docs, setDocs] = useState(DEFAULT_DOCS);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(null);
  const fileRef = useRef();
  const nextDocId = useRef(docs.length + 1);

  const handleFiles = (files) => {
    Array.from(files).forEach((file) => {
      const id = ++nextDocId.current;
      setUploading(file.name);
      setTimeout(() => {
        setDocs((d) => [
          ...d,
          {
            id,
            name: file.name,
            type: 'Other',
            size:
              file.size > 1048576
                ? `${(file.size / 1048576).toFixed(1)} MB`
                : `${Math.round(file.size / 1024)} KB`,
            date: new Date().toISOString().split('T')[0],
            status: 'pending',
          },
        ]);
        setUploading(null);
      }, 900);
    });
  };

  const removeDoc = (id) => setDocs((d) => d.filter((doc) => doc.id !== id));

  return (
    <SectionCard
      icon={Upload}
      title="Supporting Documents"
      subtitle="Policy documents, SLAs, enrollment forms, and claims guides"
    >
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
        {docs.map((doc) => {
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
    </SectionCard>
  );
}
