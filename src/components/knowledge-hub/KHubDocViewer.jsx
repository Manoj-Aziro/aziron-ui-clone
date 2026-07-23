import AgentChatSidebar from '@/components/agent/AgentChatSidebar';
import StickToBottom from '@/components/stick-to-bottom';
import { Button } from '@/components/ui/button';
import { joinBackendUrl } from '@/lib/backendUrl';
import { clearViewerFile } from '@/redux/slices/kHubSlice';
import { sendAgentMessage } from '@/redux/thunks/agentMessageThunk';
import { setCurrentQuery } from '@/redux/slices/chatSlice';
import { renderAsync } from 'docx-preview';
import mammoth from 'mammoth';
import { sanitizeHTML } from '@/utils';
import { ArrowLeft, Copy, Download, FileText, Loader2, Search, Send } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import ReactMarkdown from 'react-markdown';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'sonner';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();
const PDF_OPTIONS = { wasmUrl: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/wasm/` };

const STORAGE_KEY = 'khub_highlights';

function saveHighlight(fileId, text) {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    all[fileId] = [...(all[fileId] || []), { text, timestamp: Date.now() }];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
}

function getExt(fileName) {
  return (fileName || '').split('.').pop().toLowerCase();
}

const SUPPORTED_EXTS = [
  'pdf',
  'docx',
  'doc',
  'txt',
  'md',
  'csv',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
];

const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp'];
const IMAGE_MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
};

function createViewerFileState(buffer, ext) {
  if (ext === 'pdf') {
    return {
      blobUrl: URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' })),
      arrayBuffer: null,
      textContent: '',
    };
  }

  if (IMAGE_EXTS.includes(ext)) {
    return {
      blobUrl: URL.createObjectURL(new Blob([buffer], { type: IMAGE_MIME[ext] })),
      arrayBuffer: null,
      textContent: '',
    };
  }

  if (['docx', 'doc'].includes(ext)) {
    return {
      blobUrl: null,
      arrayBuffer: buffer,
      textContent: '',
    };
  }

  return {
    blobUrl: null,
    arrayBuffer: null,
    textContent: new TextDecoder().decode(buffer),
  };
}

// ── PDF viewer ───────────────────────────────────────────────────────────────
function FullPdfViewer({ blobUrl }) {
  const [numPages, setNumPages] = useState(null);
  const [error, setError] = useState(false);
  const containerRef = useRef(null);

  return (
    <div
      ref={containerRef}
      className="overflow-y-auto h-full flex flex-col items-center py-6 gap-4 bg-muted/20 px-4"
    >
      {error ? (
        <div className="text-sm text-destructive mt-8">Failed to load PDF.</div>
      ) : (
        <Document
          file={blobUrl}
          options={PDF_OPTIONS}
          onLoadSuccess={({ numPages: n }) => setNumPages(n)}
          onLoadError={() => setError(true)}
          loading={<Loader2 className="h-6 w-6 animate-spin text-muted-foreground mt-16" />}
        >
          {numPages &&
            Array.from({ length: numPages }, (_, i) => (
              <div key={i + 1} className="shadow-md rounded overflow-hidden mb-4">
                <Page
                  pageNumber={i + 1}
                  width={Math.min(containerRef.current?.clientWidth - 48 || 700, 860)}
                  renderTextLayer={true}
                  renderAnnotationLayer={true}
                />
              </div>
            ))}
        </Document>
      )}
    </div>
  );
}

// ── DOCX viewer ──────────────────────────────────────────────────────────────
function FullDocxViewer({ arrayBuffer }) {
  const containerRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!arrayBuffer || !containerRef.current) return;
    let cancelled = false;
    // Render into a detached element first so any library-generated markup is
    // passed through our HTML sanitizer before it reaches the live DOM.
    const scratch = document.createElement('div');
    renderAsync(arrayBuffer, scratch, undefined, {
      className: 'docx-wrapper',
      inWrapper: false,
      breakPages: true,
      trimXmlDeclaration: true,
      useBase64URL: true,
      renderHeaders: true,
      renderFooters: true,
    })
      .then(() => {
        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = sanitizeHTML(scratch.innerHTML, {
            ALLOWED_TAGS: [
              'div',
              'span',
              'p',
              'h1',
              'h2',
              'h3',
              'h4',
              'h5',
              'h6',
              'ul',
              'ol',
              'li',
              'strong',
              'em',
              'b',
              'i',
              'u',
              'table',
              'thead',
              'tbody',
              'tr',
              'td',
              'th',
              'img',
              'a',
              'br',
              'hr',
              'section',
              'article',
              'header',
              'footer',
              'style',
            ],
          });
        }
        if (!cancelled) setLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setError('Failed to render document');
          console.error(err);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [arrayBuffer]);

  return (
    <div className="overflow-y-auto h-full px-8 py-6 bg-white dark:bg-background">
      {loading && <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div ref={containerRef} className="docx-container max-w-[860px] mx-auto" />
    </div>
  );
}

// ── Legacy .doc viewer (mammoth → HTML) ──────────────────────────────────────
function FullDocViewer({ arrayBuffer, fileName, onDownload }) {
  const containerRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!arrayBuffer) return;
    let cancelled = false;
    mammoth
      .convertToHtml({ arrayBuffer })
      .then(({ value: html }) => {
        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = sanitizeHTML(html);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error(err);
          setFailed(true);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [arrayBuffer]);

  if (failed) return <UnsupportedView fileName={fileName} onDownload={onDownload} />;

  return (
    <div className="overflow-y-auto h-full px-8 py-6 bg-white dark:bg-background">
      {loading && <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />}
      <div ref={containerRef} className="max-w-[860px] mx-auto prose prose-sm dark:prose-invert" />
    </div>
  );
}

// ── Text / Markdown viewer ───────────────────────────────────────────────────
function TextViewer({ text, ext }) {
  return (
    <div className="overflow-y-auto h-full px-8 py-6 bg-white dark:bg-background">
      <div className="max-w-[860px] mx-auto">
        {ext === 'md' ? (
          <div className="prose prose-sm dark:prose-invert max-w-none">
            <ReactMarkdown>{text}</ReactMarkdown>
          </div>
        ) : (
          <pre className="text-sm font-mono whitespace-pre-wrap break-words leading-relaxed text-foreground">
            {text}
          </pre>
        )}
      </div>
    </div>
  );
}

// ── CSV viewer ───────────────────────────────────────────────────────────────
function CsvViewer({ text }) {
  const rows = text
    .trim()
    .split('\n')
    .map((line) => line.split(',').map((c) => c.trim().replace(/^"|"$/g, '')));
  const headers = rows[0] || [];
  const body = rows.slice(1);
  return (
    <div className="overflow-auto h-full p-6">
      <table className="text-xs border-collapse w-full">
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th
                key={i}
                className="border border-border px-3 py-1.5 bg-muted text-left font-medium"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, ri) => (
            <tr key={ri} className="hover:bg-muted/40">
              {row.map((cell, ci) => (
                <td key={ci} className="border border-border px-3 py-1.5">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Unsupported file ─────────────────────────────────────────────────────────
function UnsupportedView({ fileName, onDownload }) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-muted-foreground">
      <FileText className="h-12 w-12 opacity-40" />
      <p className="text-sm font-medium">{fileName}</p>
      <p className="text-xs">Preview not available for this file type.</p>
      <Button variant="outline" size="sm" onClick={onDownload}>
        <Download className="h-4 w-4 mr-1" /> Download
      </Button>
    </div>
  );
}

// ── Main viewer ───────────────────────────────────────────────────────────────
export default function KHubDocViewer() {
  const dispatch = useDispatch();
  const { viewerFile } = useSelector((s) => s.kHub);
  const token = useSelector((s) => s.auth?.token);

  const [blobUrl, setBlobUrl] = useState(null);
  const [arrayBuffer, setArrayBuffer] = useState(null);
  const [textContent, setTextContent] = useState('');
  const [loadingFile, setLoadingFile] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [selectedText, setSelectedText] = useState('');
  const [selectionPos, setSelectionPos] = useState(null);

  const fileName = viewerFile?.file_name || 'Document';
  const vectorDbId = viewerFile?.vector_db_id;
  const fileId = viewerFile?.id;
  const ext = getExt(fileName);
  const isSupported = SUPPORTED_EXTS.includes(ext);

  const kbAgent = vectorDbId
    ? {
        id: vectorDbId,
        name: fileName,
        provider: 'anthropic',
        model: 'claude-sonnet-4-6',
        isFlow: false,
        isKnowledgeHub: true,
        quick_prompts: [],
        is_preview: false,
        collectionId: viewerFile?.collection_id,
        fileId: viewerFile?.id,
      }
    : null;

  const streamUrl =
    vectorDbId && fileId
      ? joinBackendUrl(`/api/v1/vectordb/${vectorDbId}/files/${fileId}/stream`)
      : null;

  // Fetch file bytes
  useEffect(() => {
    // Clear stale preview state so old content never bleeds into the new load.
    setBlobUrl(null);
    setArrayBuffer(null);
    setTextContent('');

    if (!streamUrl || !isSupported) {
      setLoadingFile(false);
      return;
    }
    setLoadingFile(true);
    setLoadError(null);

    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    // Track the URL created in this effect invocation so cleanup can revoke it
    // even when the async callback hasn't resolved before the effect re-runs.
    let objectUrl = null;
    let cancelled = false;

    fetch(streamUrl, { headers })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        if (cancelled) return;
        const viewerState = createViewerFileState(buf, ext);
        objectUrl = viewerState.blobUrl;
        setBlobUrl(viewerState.blobUrl);
        setArrayBuffer(viewerState.arrayBuffer);
        setTextContent(viewerState.textContent);
        setLoadingFile(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err.message);
        setLoadingFile(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [streamUrl, ext, isSupported]); // eslint-disable-line react-hooks/exhaustive-deps

  // Text selection → floating button
  const handleMouseUp = useCallback(() => {
    const sel = window.getSelection();
    const text = sel?.toString().trim();
    if (text && text.length > 5) {
      try {
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        setSelectedText(text);
        setSelectionPos({ x: rect.left, y: rect.top - 48 });
      } catch {
        /* ignore */
      }
    } else {
      setSelectedText('');
      setSelectionPos(null);
    }
  }, []);

  // Dismiss floating button on outside click
  useEffect(() => {
    if (!selectionPos) return;
    const handler = (e) => {
      if (!e.target.closest('[data-selection-toolbar]')) {
        setSelectedText('');
        setSelectionPos(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [selectionPos]);

  const handleExplain = () => {
    setSelectionPos(null);
    if (!selectedText || !vectorDbId) return;
    dispatch(
      sendAgentMessage({
        agentId: vectorDbId,
        message: `Explain this: ${selectedText}`,
        agent: kbAgent,
      })
    );
  };

  const handleCopy = () => {
    setSelectionPos(null);
    navigator.clipboard.writeText(selectedText).catch(() => {});
    toast.success('Copied');
  };

  const handleHighlight = () => {
    setSelectionPos(null);
    if (!selectedText || !fileId) return;
    saveHighlight(fileId, selectedText);
    toast.success('Highlight saved');
  };

  const handleSendToChat = () => {
    setSelectionPos(null);
    if (!selectedText || !vectorDbId) return;
    dispatch(setCurrentQuery(selectedText));
  };

  const handleDownload = useCallback(() => {
    if (!streamUrl) return;
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    fetch(streamUrl, { headers })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      })
      .catch(() => toast.error('Download failed'));
  }, [streamUrl, token, fileName]);

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-4 py-2 border-b shrink-0">
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 shrink-0"
          onClick={() => dispatch(clearViewerFile())}
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
        <span className="font-medium text-sm truncate flex-1">{fileName}</span>
        {streamUrl && (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0"
            title="Download"
            onClick={handleDownload}
          >
            <Download className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 min-h-0">
        {/* Content */}
        <div className="flex-1 min-w-0 relative" onMouseUp={handleMouseUp}>
          {loadingFile ? (
            <div className="flex items-center justify-center h-full gap-2 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm">Loading document…</span>
            </div>
          ) : loadError ? (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-destructive">
              <p className="text-sm">Failed to load: {loadError}</p>
              {streamUrl && (
                <Button variant="outline" size="sm" onClick={handleDownload}>
                  <Download className="h-4 w-4 mr-1" />
                  Download
                </Button>
              )}
            </div>
          ) : !isSupported ? (
            <UnsupportedView fileName={fileName} onDownload={handleDownload} />
          ) : IMAGE_EXTS.includes(ext) && blobUrl ? (
            <div className="overflow-auto h-full flex items-center justify-center p-6 bg-muted/20">
              <img
                src={blobUrl}
                alt={fileName}
                className="max-w-full max-h-full object-contain rounded shadow-md"
              />
            </div>
          ) : ext === 'pdf' && blobUrl ? (
            <FullPdfViewer blobUrl={blobUrl} />
          ) : ext === 'docx' && arrayBuffer ? (
            <FullDocxViewer arrayBuffer={arrayBuffer} />
          ) : ext === 'doc' && arrayBuffer ? (
            <FullDocViewer
              arrayBuffer={arrayBuffer}
              fileName={fileName}
              onDownload={handleDownload}
            />
          ) : ['txt', 'md'].includes(ext) ? (
            <TextViewer text={textContent} ext={ext} />
          ) : ext === 'csv' ? (
            <CsvViewer text={textContent} />
          ) : (
            <UnsupportedView fileName={fileName} onDownload={handleDownload} />
          )}

          {/* Floating selection toolbar */}
          {selectionPos && selectedText && (
            <div
              data-selection-toolbar
              className="fixed z-50 bg-background border rounded-lg shadow-lg flex items-center gap-0.5 px-1.5 py-1"
              style={{ top: selectionPos.y, left: selectionPos.x }}
            >
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs gap-1 px-2"
                onClick={handleExplain}
              >
                <Search className="h-3 w-3" /> Explain
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={handleHighlight}
                title="Highlight"
              >
                <span className="text-xs">🖊</span>
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={handleCopy}
                title="Copy"
              >
                <Copy className="h-3 w-3" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={handleSendToChat}
                title="Send to chat"
              >
                <Send className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>

        {/* AI assistant panel — pinned to this hub */}
        {kbAgent && (
          <div className="w-[300px] shrink-0 border-l flex flex-col overflow-hidden">
            <StickToBottom className="w-full flex-1 min-h-0">
              <AgentChatSidebar agent={kbAgent} onClose={null} />
            </StickToBottom>
          </div>
        )}
      </div>
    </div>
  );
}
