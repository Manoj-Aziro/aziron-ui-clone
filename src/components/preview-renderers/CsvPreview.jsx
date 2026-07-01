import { useState, useEffect, useMemo, memo } from 'react';
import PropTypes from 'prop-types';
import { Loader2 } from 'lucide-react';

const parseCsvPreview = (text) => {
  const lines = text.split('\n').filter((line) => line.trim());
  return lines.slice(0, 6).map((line, rowIndex) => {
    const fields = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      const nextChar = line[i + 1];

      if (char === '"') {
        if (inQuotes && nextChar === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        fields.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }

    fields.push(current.trim());
    const cells = fields.slice(0, 4).map((value, cellIndex) => ({
      key: `${rowIndex}-${cellIndex}-${value}`,
      value,
    }));
    return {
      cells,
      key: `${rowIndex}-${fields.join('\u001f')}`,
    };
  });
};

const decodeDataUrlText = (dataUrl) => {
  if (!dataUrl?.includes('base64,')) return null;
  try {
    return globalThis.atob(dataUrl.split(',')[1]);
  } catch {
    return null;
  }
};

/**
 * CsvPreview Component
 * Displays the first 6 rows and 4 columns of a CSV file as a table
 */
function CsvPreviewInternal({ file, fileObj }) {
  const externalText = useMemo(() => {
    if (fileObj?.preview && fileObj.preview !== 'csv-preview') {
      return fileObj.preview;
    }
    return decodeDataUrlText(fileObj?.data);
  }, [fileObj?.data, fileObj?.preview]);
  const externalData = useMemo(() => {
    if (!externalText) return null;
    try {
      return parseCsvPreview(externalText);
    } catch {
      return null;
    }
  }, [externalText]);

  const [data, setData] = useState(() => externalData || []);
  const [loading, setLoading] = useState(() => Boolean(file && !externalData));
  const [error, setError] = useState(() => (!file && !externalData ? 'No file provided' : null));

  useEffect(() => {
    if (externalData) {
      return;
    }

    if (!file) {
      return;
    }

    let isActive = true; // Flag to ignore updates after unmount/file change
    queueMicrotask(() => {
      if (!isActive) return;
      setLoading(true);
      setError(null);
    });

    file
      .text()
      .then((text) => {
        if (!isActive) return; // Ignore if component unmounted or file changed

        try {
          setData(parseCsvPreview(text));
          setLoading(false);
        } catch {
          setError('Failed to parse CSV');
          setLoading(false);
        }
      })
      .catch(() => {
        if (!isActive) return; // Ignore if component unmounted or file changed

        setError('Failed to read CSV file');
        setLoading(false);
      });

    // Cleanup: mark as inactive to ignore pending read operations
    return () => {
      isActive = false;
    };
  }, [file, externalData]);

  const displayData = externalData || data;
  const displayLoading = !externalData && loading;
  const displayError = externalData ? null : error;

  if (displayLoading) {
    return (
      <div className="flex items-center justify-center w-full h-full bg-muted">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (displayError) {
    return (
      <div className="flex items-center justify-center w-full h-full bg-muted p-2">
        <p className="text-xs text-destructive text-center">{displayError}</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-background p-0.5 overflow-hidden">
      <div className="w-full h-full overflow-auto">
        <table className="w-full border-collapse">
          <tbody>
            {displayData.map((row, rowIndex) => (
              <tr key={row.key} className={rowIndex === 0 ? 'bg-muted font-semibold' : ''}>
                {row.cells.map((cell) => (
                  <td
                    key={cell.key}
                    className="border border-border px-0.5 py-0.5 text-[6px] truncate max-w-[20px]"
                    title={cell.value}
                  >
                    {cell.value}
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
    preview: PropTypes.string,
    type: PropTypes.string,
  }),
};

// Wrapper component with memo and key-based remounting
export const CsvPreview = memo(function CsvPreview({ file, fileObj }) {
  // Use file name as key to force remount when file changes, preventing content flashing
  const key = file?.name || fileObj?.name || 'default';

  return <CsvPreviewInternal key={key} file={file} fileObj={fileObj} />;
});

CsvPreview.propTypes = {
  file: PropTypes.instanceOf(File),
  fileObj: PropTypes.shape({
    data: PropTypes.string,
    name: PropTypes.string,
    preview: PropTypes.string,
    type: PropTypes.string,
  }),
};

export default CsvPreview;
