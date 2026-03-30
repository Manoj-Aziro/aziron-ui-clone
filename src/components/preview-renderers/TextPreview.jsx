import { useState, useEffect, memo } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';

/**
 * TextPreview Component
 * Displays the first 15 lines of a text file
 */
function TextPreviewInternal({ file, fileObj: _fileObj }) {
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(() => Boolean(file));
  const [error, setError] = useState(() => (!file ? 'No file provided' : null));

  useEffect(() => {
    if (!file) {
      return;
    }

    let isActive = true; // Flag to ignore updates after unmount/file change
    const reader = new FileReader();

    reader.onload = (e) => {
      if (!isActive) return; // Ignore if component unmounted or file changed

      try {
        const text = e.target.result;
        // Get first 15 lines
        const lines = text.split('\n').slice(0, 15);
        setContent(lines.join('\n'));
        setLoading(false);
      } catch {
        setError('Failed to read text file');
        setLoading(false);
      }
    };

    reader.onerror = () => {
      if (!isActive) return; // Ignore if component unmounted or file changed

      setError('Failed to read text file');
      setLoading(false);
    };

    reader.readAsText(file);

    // Cleanup: mark as inactive to ignore pending read operations
    return () => {
      isActive = false;
    };
  }, [file]);

  if (loading) {
    return (
      <div className="flex items-center justify-center w-full h-full bg-muted">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center w-full h-full bg-muted p-2">
        <p className="text-xs text-destructive text-center">{error}</p>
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
