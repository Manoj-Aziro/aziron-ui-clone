import { useState, useEffect, memo } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';

/**
 * CsvPreview Component
 * Displays the first 6 rows and 4 columns of a CSV file as a table
 */
function CsvPreviewInternal({ file, fileObj: _fileObj }) {
  const [data, setData] = useState([]);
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
        // Parse CSV with proper handling of escaped quotes per RFC 4180
        const lines = text.split('\n').filter((line) => line.trim());
        const parsed = lines.slice(0, 6).map((line) => {
          // Handle quoted fields, escaped quotes (""), and split by comma
          const fields = [];
          let current = '';
          let inQuotes = false;

          for (let i = 0; i < line.length; i++) {
            const char = line[i];
            const nextChar = line[i + 1];

            if (char === '"') {
              if (inQuotes && nextChar === '"') {
                // Escaped quote ("") - add one quote to current field
                current += '"';
                i++; // Skip the next quote
              } else {
                // Toggle quote state (entering or exiting quoted field)
                inQuotes = !inQuotes;
              }
            } else if (char === ',' && !inQuotes) {
              // Field separator outside quotes
              fields.push(current.trim());
              current = '';
            } else {
              current += char;
            }
          }
          fields.push(current.trim());

          // Return first 4 columns
          return fields.slice(0, 4);
        });

        setData(parsed);
        setLoading(false);
      } catch {
        setError('Failed to parse CSV');
        setLoading(false);
      }
    };

    reader.onerror = () => {
      if (!isActive) return; // Ignore if component unmounted or file changed

      setError('Failed to read CSV file');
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
                    title={cell}
                  >
                    {cell}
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

CsvPreviewInternal.propTypes = {
  file: PropTypes.instanceOf(File),
  fileObj: PropTypes.shape({
    data: PropTypes.string,
    name: PropTypes.string,
    type: PropTypes.string,
  }),
};

// Wrapper component with memo and key-based remounting
export const CsvPreview = memo(function CsvPreview({ file, fileObj }) {
  // Use file name as key to force remount when file changes, preventing content flashing
  const key = file?.name || fileObj?.name || 'default';

  return <CsvPreviewInternal key={key} file={file} fileObj={fileObj} />;
});

export default CsvPreview;
