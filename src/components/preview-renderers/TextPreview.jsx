import { useState, useEffect, useMemo, memo } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';

/**
 * TextPreview Component
 * Displays the first 15 lines of a text file
 */
function TextPreviewInternal({ file, fileObj }) {
  // fileObj.preview = plain text stored by filePreviewGenerator (upload thumbnails after fulfill)
  // fileObj.data = base64 data URL from convertFilesToBase64 or history API fetch
  // Extract first so React Compiler can track scalar deps (optional chaining in dep arrays is unsupported)
  const fileObjPreview = fileObj?.preview ?? null;
  const fileObjData = fileObj?.data ?? null;

  const externalContent = useMemo(() => {
    if (fileObjPreview) {
      return fileObjPreview.split('\n').slice(0, 15).join('\n');
    }
    if (fileObjData?.includes('base64,')) {
      try {
        const decoded = atob(fileObjData.split(',')[1]);
        return decoded.split('\n').slice(0, 15).join('\n');
      } catch {
        return null;
      }
    }
    return null;
  }, [fileObjPreview, fileObjData]);

  const [localContent, setLocalContent] = useState(null);
  const [readFailed, setReadFailed] = useState(false);

  useEffect(() => {
    // External content available — no FileReader needed.
    // This also handles the race condition where fileObj.preview arrives (upload fulfilled)
    // while a FileReader is still in flight: cleanup sets isActive=false so the old
    // FileReader result is discarded, and externalContent is used directly.
    if (externalContent) return;
    if (!file) return;

    let isActive = true;
    const reader = new FileReader();

    reader.onload = (e) => {
      if (!isActive) return;
      try {
        const text = e.target.result;
        setLocalContent(text.split('\n').slice(0, 15).join('\n'));
      } catch {
        setReadFailed(true);
      }
    };

    reader.onerror = () => {
      if (!isActive) return;
      setReadFailed(true);
    };

    reader.readAsText(file);

    return () => {
      isActive = false;
    };
  }, [file, externalContent]);

  const content = externalContent || localContent;

  if (!content) {
    if (readFailed) {
      return (
        <div className="flex items-center justify-center w-full h-full bg-muted p-2">
          <p className="text-xs text-destructive text-center">Failed to read text file</p>
        </div>
      );
    }
    if (!file && !externalContent) {
      return (
        <div className="flex items-center justify-center w-full h-full bg-muted p-2">
          <p className="text-xs text-destructive text-center">No file provided</p>
        </div>
      );
    }
    return (
      <div className="flex items-center justify-center w-full h-full bg-muted">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-background p-1 overflow-hidden">
      <pre className="text-[6px] leading-tight text-foreground whitespace-pre-wrap break-words font-mono">
        {content}
      </pre>
    </div>
  );
}

TextPreviewInternal.propTypes = {
  file: PropTypes.instanceOf(File),
  fileObj: PropTypes.shape({
    data: PropTypes.string,
    preview: PropTypes.string,
    name: PropTypes.string,
    type: PropTypes.string,
  }),
};

// Wrapper component with memo and key-based remounting
export const TextPreview = memo(function TextPreview({ file, fileObj }) {
  // Use file name as key to force remount when file changes, preventing content flashing
  const key = file?.name || fileObj?.name || 'default';

  return <TextPreviewInternal key={key} file={file} fileObj={fileObj} />;
});

export default TextPreview;
