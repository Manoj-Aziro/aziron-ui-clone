import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import PropTypes from 'prop-types';

import { generateCsv, downloadCsv } from '@/utils/csvHelper';

const CsvExportButton = ({ data = [], filename = 'data.csv', headerMap = {} }) => {
  const handleExport = () => {
    const csv = generateCsv(data, headerMap);
    downloadCsv(csv, filename);
  };

  return (
    <Button onClick={handleExport} variant="outline">
      <Download className="h-4 w-4 mr-2" />
      Export CSV
    </Button>
  );
};

CsvExportButton.propTypes = {
  data: PropTypes.arrayOf(PropTypes.object),
  filename: PropTypes.string,
  headerMap: PropTypes.object,
};

export default CsvExportButton;
