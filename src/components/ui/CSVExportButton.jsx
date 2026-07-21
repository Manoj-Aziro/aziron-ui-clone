import { Button } from '@/components/ui/button';
import { Download, FileSpreadsheet } from 'lucide-react';
import PropTypes from 'prop-types';

import { generateCsv, downloadCsv, downloadExcel } from '@/utils/csvHelper';

const CsvExportButton = ({
  data = [],
  filename = 'data.csv',
  headerMap = {},
  currency,
  excelOptions = {},
}) => {
  const handleExport = () => {
    const csv = generateCsv(data, headerMap);
    downloadCsv(csv, filename);
  };

  const handleExcelExport = async () => {
    await downloadExcel(data, filename, {
      headerMap,
      currency,
      ...excelOptions,
    });
  };

  return (
    <>
      <Button onClick={handleExport} variant="outline">
        <Download className="h-4 w-4 mr-2" />
        Export CSV
      </Button>
      <Button onClick={handleExcelExport} variant="outline">
        <FileSpreadsheet className="h-4 w-4 mr-2" />
        Export Excel
      </Button>
    </>
  );
};

CsvExportButton.propTypes = {
  data: PropTypes.oneOfType([PropTypes.array, PropTypes.object]),
  filename: PropTypes.string,
  headerMap: PropTypes.object,
  currency: PropTypes.string,
  excelOptions: PropTypes.object,
};

export default CsvExportButton;
