import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import PropTypes from 'prop-types';
import aziroSymbolDataUri from '@/assets/png/aziroSymbol.png?inline';

// Convert the logo to a Blob URL so @react-pdf/renderer fetches it via the
// browser's native fetch path (avoids the "Buffer is not defined" warning that
// react-pdf triggers when decoding a base64 data URI with Node's Buffer API).
// Falls back to the raw value when ?inline returns a URL instead of a data URI
// (Vite dev server behaviour) — react-pdf handles plain URLs fine in that case.
const aziroSymbol = (() => {
  if (!aziroSymbolDataUri.startsWith('data:')) return aziroSymbolDataUri;
  const commaIdx = aziroSymbolDataUri.indexOf(',');
  const header = aziroSymbolDataUri.slice(0, commaIdx);
  const base64 = aziroSymbolDataUri.slice(commaIdx + 1);
  const mimeMatch = header.match(/:(.*?);/);
  if (!mimeMatch) return aziroSymbolDataUri;
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mimeMatch[1] }));
})();

// Define styles that match the HTML preview exactly
// Based on PDF_STYLE_CONFIG and PaginatedDocument styling
const styles = StyleSheet.create({
  page: {
    paddingTop: 50,
    paddingBottom: 50,
    paddingLeft: 50,
    paddingRight: 50,
    fontSize: 11,
    lineHeight: 1.15,
    fontFamily: 'Helvetica',
    backgroundColor: '#ffffff',
    color: '#374151', // text-gray-700
  },
  // Header with logo and horizontal line below
  header: {
    marginBottom: 4,
    paddingBottom: 8,
    borderBottom: '1pt solid #d1d5db', // border-gray-300
  },
  headerLogo: {
    width: 48,
    height: 48,
    marginBottom: 8,
  },
  // Name section
  name: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#05339C', // Blue color from config
    marginTop: 4,
    marginBottom: 8,
    lineHeight: 1.15,
  },
  basic: {
    fontWeight: 'normal',
  },
  // Section title
  sectionTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#05339C', // Blue color from config
    marginTop: 10,
    marginBottom: 10,
    lineHeight: 1.15,
  },
  // Content container
  content: {
    paddingTop: 6,
    paddingBottom: 6,
    paddingLeft: 4,
    paddingRight: 4,
  },
  // Paragraph text
  paragraph: {
    fontSize: 11,
    lineHeight: 1.15,
    color: '#374151',
    marginBottom: 10,
    textAlign: 'justify',
  },
  // Key-value pairs
  keyValue: {
    fontSize: 11,
    marginBottom: 10,
    color: '#374151',
    lineHeight: 1.15,
  },
  keyLabel: {
    fontWeight: 'bold',
  },
  // Timeline items (experience, education)
  timelineItem: {
    marginBottom: 10,
  },
  timelineTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#111827', // text-gray-900
    marginTop: 10,
    marginBottom: 10,
    lineHeight: 1.15,
  },
  timelineOrganization: {
    fontSize: 11,
    color: '#05339C', // Blue color from config
    lineHeight: 1.15,
  },
  timelineDate: {
    fontSize: 10,
    fontWeight: 'normal',
    color: '#111827', // text-gray-900
    lineHeight: 1.15,
  },
  timelineDescription: {
    fontSize: 11,
    color: '#374151',
    marginBottom: 10,
    lineHeight: 1.15,
  },
  // Highlights/bullet points
  highlight: {
    fontSize: 11,
    color: '#374151',
    marginBottom: 2,
    marginLeft: 20,
    lineHeight: 1.15,
  },
  // List items
  listItem: {
    fontSize: 11,
    color: '#374151',
    marginBottom: 2,
    marginLeft: 20,
    lineHeight: 1.15,
  },
  tagsGroup: {
    marginBottom: 2,
  },
  // Tags group styling
  tagsGroupTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#111827',
    lineHeight: 1.15,
  },
});

// Component to render key-value section
const KeyValueSection = ({ data }) => {
  if (!data || typeof data !== 'object') return null;

  return (
    <View>
      {Object.entries(data).map(([key, value]) => {
        if (!value) return null;
        return (
          <Text key={key} style={styles.keyValue}>
            <Text style={styles.keyLabel}>{key}: </Text>
            {String(value)}
          </Text>
        );
      })}
    </View>
  );
};

KeyValueSection.propTypes = {
  data: PropTypes.object,
};

// Component to render paragraph section
const ParagraphSection = ({ data }) => {
  if (!data || typeof data !== 'string') return null;
  return <Text style={styles.paragraph}>{data}</Text>;
};

ParagraphSection.propTypes = {
  data: PropTypes.string,
};

// Component to render timeline section (experience, education)
const TimelineSection = ({ data }) => {
  if (!Array.isArray(data)) return null;

  return (
    <View>
      {data.map((item, index) => (
        <View key={index} style={styles.timelineItem}>
          {/* Title with organization and date on same line - matching HTML preview */}
          <Text style={styles.timelineTitle}>
            {item.title}
            {item.organization && (
              <>
                <Text style={styles.basic}> at </Text>
                <Text style={styles.timelineOrganization}>{item.organization}</Text>
              </>
            )}
            {(item.startDate || item.endDate) && (
              <Text style={styles.timelineDate}>
                {' ('}
                {item.startDate}
                {item.endDate && ` - ${item.endDate}`}
                {')'}
              </Text>
            )}
          </Text>
          {item.description && <Text style={styles.timelineDescription}>{item.description}</Text>}
          {item.highlights && item.highlights.length > 0 && (
            <View>
              {item.highlights.map((highlight, idx) => (
                <Text key={idx} style={styles.highlight}>
                  • {highlight}
                </Text>
              ))}
            </View>
          )}
        </View>
      ))}
    </View>
  );
};

TimelineSection.propTypes = {
  data: PropTypes.arrayOf(PropTypes.object),
};

// Component to render tags section (skills, languages) with grouping support
const TagsSection = ({ data }) => {
  if (!Array.isArray(data)) return null;

  // Check if data is array of objects with title and highlights (grouped format)
  const isGrouped = data.length > 0 && typeof data[0] === 'object' && data[0].highlights;

  if (isGrouped) {
    return (
      <View>
        {data.map((group, index) => (
          <Text key={index} style={styles.tagsGroup}>
            <Text style={styles.tagsGroupTitle}>{group.title}: </Text>
            <Text>{group.highlights.join(', ')}</Text>
          </Text>
        ))}
      </View>
    );
  }

  // Fallback: render as simple comma-separated list
  const tagsText = data.join(', ');
  return <Text style={styles.paragraph}>{tagsText}</Text>;
};

TagsSection.propTypes = {
  data: PropTypes.oneOfType([
    PropTypes.arrayOf(PropTypes.string),
    PropTypes.arrayOf(PropTypes.object),
  ]),
};

// Component to render list section (certifications, references)
const ListSection = ({ data }) => {
  if (!Array.isArray(data)) return null;

  return (
    <View>
      {data.map((item, index) => {
        const itemText =
          typeof item === 'string'
            ? item
            : [item.name, item.issuer, item.date].filter(Boolean).join(' - ');

        return (
          <Text key={index} style={styles.listItem}>
            • {itemText}
          </Text>
        );
      })}
    </View>
  );
};

ListSection.propTypes = {
  data: PropTypes.arrayOf(PropTypes.oneOfType([PropTypes.string, PropTypes.object])),
};

// Main PDF Document Template
const professionalDlTemplate = ({ documentData }) => {
  if (!documentData) return null;

  const { sections = [], metadata = {}, header = {} } = documentData;

  // Use aziroSymbol as default logo (matching PaginatedDocument behavior)
  const logoSrc = header?.logo || aziroSymbol;

  // Extract contact info for header
  const contactSection = sections.find(
    (section) => section.id === 'personal-info' || section.id === 'contact'
  );
  const contactData = contactSection?.data || {};

  // Get name
  const name = contactData.Name || metadata?.author || 'DOCUMENT';

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header with logo and horizontal line (matching preview) - fixed on all pages */}
        <View style={styles.header} fixed>
          <Image src={logoSrc} alt="Logo" style={styles.headerLogo} />
        </View>

        {/* Content wrapper with padding (matching preview) */}
        <View style={styles.content}>
          {/* Name */}
          <Text style={styles.name}>{name.toUpperCase()}</Text>

          {/* Render all sections except contact */}
          {sections
            .filter(
              (section) =>
                section.visible !== false &&
                section.id !== 'personal-info' &&
                section.id !== 'contact'
            )
            .map((section) => (
              <View key={section.id}>
                {section.title && <Text style={styles.sectionTitle}>{section.title}</Text>}

                {section.type === 'keyValue' && <KeyValueSection data={section.data} />}
                {section.type === 'paragraph' && <ParagraphSection data={section.data} />}
                {section.type === 'timeline' && <TimelineSection data={section.data} />}
                {section.type === 'tags' && <TagsSection data={section.data} />}
                {section.type === 'list' && <ListSection data={section.data} />}
              </View>
            ))}
        </View>

        {/* No footer - matching the preview which doesn't show footer */}
      </Page>
    </Document>
  );
};

professionalDlTemplate.propTypes = {
  documentData: PropTypes.shape({
    metadata: PropTypes.object,
    header: PropTypes.object,
    sections: PropTypes.array,
    footer: PropTypes.object,
  }).isRequired,
};

export default professionalDlTemplate;
