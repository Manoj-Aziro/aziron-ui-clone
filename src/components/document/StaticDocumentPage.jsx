import PropTypes from 'prop-types';

/**
 * Static Document Page Component
 * Simplified version for PDF generation
 * Renders content that html2pdf.js will paginate automatically
 * Headers and footers are added programmatically by html-to-pdf.js
 */
export default function StaticDocumentPage({ Template, documentData, styleConfig, header }) {
  if (!documentData || !documentData.sections) return null;

  return (
    <div style={{ backgroundColor: '#ffffff', padding: '0', margin: '0' }}>
      {/* Header with logo if provided - will appear on first page */}
      {header && header.logo && (
        <header className={styleConfig.header} style={{ marginBottom: '20px' }}>
          <div className={styleConfig.logoContainer}>
            <img src={header.logo} alt="Logo" className={styleConfig.logo} />
          </div>
        </header>
      )}

      {/* Main content - html2pdf will split across pages automatically */}
      <main>
        <Template documentData={documentData} styleConfig={styleConfig} />
      </main>
    </div>
  );
}

StaticDocumentPage.propTypes = {
  Template: PropTypes.elementType.isRequired,
  documentData: PropTypes.shape({
    sections: PropTypes.array.isRequired,
    metadata: PropTypes.object,
  }).isRequired,
  styleConfig: PropTypes.object.isRequired,
  header: PropTypes.shape({
    logo: PropTypes.string,
  }),
};
