import { useState, useEffect, memo } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';

const dataUrlToArrayBuffer = (dataUrl) => {
  if (!dataUrl) return null;
  try {
    const base64Data = dataUrl.split(',')[1] || dataUrl;
    const binaryString = window.atob(base64Data);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString[i].codePointAt(0);
    }
    return bytes.buffer;
  } catch {
    return null;
  }
};

/**
 * ExcelPreview Component
 * Displays the first 6 rows and 4 columns of an Excel file (.xls, .xlsx)
 * XLSX library is lazy-loaded to reduce initial bundle size
 */
function ExcelPreviewInternal({ file, fileObj }) {
  const hasSource = Boolean(file || fileObj?.data);
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(() => hasSource);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!hasSource) {
      return;
    }

    let isActive = true; // Flag to ignore updates after unmount/file change
    queueMicrotask(() => {
      if (!isActive) return;
      setLoading(true);
      setError(null);
    });

    const renderPreview = async (arrayBuffer) => {
      try {
        // Lazy load XLSX library only when needed
        const XLSX = await import('xlsx');
        if (!isActive) return;

        const data = new Uint8Array(arrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });

        // Get first sheet
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        // Convert to JSON
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

        // Get first 6 rows and 4 columns
        const preview = jsonData
          .slice(0, 6)
          .map((row) => (Array.isArray(row) ? row.slice(0, 4) : []));

        setData(preview);
        setLoading(false);
      } catch (err) {
        console.error('Excel parse error:', err);
        setError('Failed to parse Excel file');
        setLoading(false);
      }
    };

    if (fileObj?.data && !file) {
      const arrayBuffer = dataUrlToArrayBuffer(fileObj.data);
      if (arrayBuffer) {
        renderPreview(arrayBuffer);
      } else {
        queueMicrotask(() => {
          if (!isActive) return;
          setError('Failed to read Excel file');
          setLoading(false);
        });
      }
      return () => {
        isActive = false;
      };
    }

    const reader = new FileReader();

    reader.onload = async (e) => {
      if (!isActive) return; // Ignore if component unmounted or file changed
      renderPreview(e.target.result);
    };

    reader.onerror = () => {
      if (!isActive) return; // Ignore if component unmounted or file changed

      setError('Failed to read Excel file');
      setLoading(false);
    };

    reader.readAsArrayBuffer(file);

    // Cleanup: mark as inactive to ignore pending read operations
    return () => {
      isActive = false;
    };
  }, [file, fileObj?.data, hasSource]);

  if (!hasSource) {
    return (
      <div className="flex items-center justify-center w-full h-full bg-muted p-2">
        <p className="text-xs text-destructive text-center">No file provided</p>
      </div>
    );
  }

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
    <div className="w-full h-full bg-background p-0.5 overflow-hidden">
      <div className="w-full h-full overflow-auto">
        <table className="w-full border-collapse">
          <tbody>
            {data.map((row, rowIndex) => (
              <tr key={rowIndex} className={rowIndex === 0 ? 'bg-muted font-semibold' : ''}>
                {row.map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    className="border border-border px-0.5 py-0.5 text-[6px] truncate max-w-[20px]"
                    title={String(cell)}
                  >
                    {String(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

ExcelPreviewInternal.propTypes = {
  file: PropTypes.instanceOf(File),
  fileObj: PropTypes.shape({
    data: PropTypes.string,
    name: PropTypes.string,
    type: PropTypes.string,
  }),
};

// Wrapper component with memo and key-based remounting
export const ExcelPreview = memo(function ExcelPreview({ file, fileObj }) {
  // Use file name as key to force remount when file changes, preventing content flashing
  const key = file?.name || fileObj?.name || 'default';

  return <ExcelPreviewInternal key={key} file={file} fileObj={fileObj} />;
});

export default ExcelPreview;
