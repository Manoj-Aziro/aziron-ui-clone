import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import PropTypes from 'prop-types';
// ?inline forces Vite to embed the PNG as a base64 data URI at build time,
// bypassing the production CDN which would otherwise serve the asset as WebP.
// globalThis.Buffer (polyfilled in main.jsx) lets @react-pdf/renderer decode
// the data URI correctly, so no Blob URL conversion is needed.
import aziroSymbol from '@/assets/png/aziroSymbol.png?inline';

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

function createUniqueKey() {
  const keyCounts = new Map();

  return (prefix, value) => {
    const baseKey = `${prefix}-${stringifyKeyPart(value)}`;
    const count = keyCounts.get(baseKey) || 0;
    keyCounts.set(baseKey, count + 1);

    return count === 0 ? baseKey : `${baseKey}-${count + 1}`;
  };
}

function stringifyKeyPart(value) {
  if (value === null || value === undefined) {
    return String(value);
  }

  if (typeof value !== 'object') {
    return String(value);
  }

  if (value.id) {
    return String(value.id);
  }

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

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

  const timelineItemKey = createUniqueKey();
  const highlightKey = createUniqueKey();

  return (
    <View>
      {data.map((item) => (
        <View key={timelineItemKey('timeline', item)} style={styles.timelineItem}>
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
              {item.highlights.map((highlight) => (
                <Text key={highlightKey('highlight', highlight)} style={styles.highlight}>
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
    const groupKey = createUniqueKey();

    return (
      <View>
        {data.map((group) => (
          <Text key={groupKey('tag-group', group)} style={styles.tagsGroup}>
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

  const listItemKey = createUniqueKey();

  return (
    <View>
      {data.map((item) => {
        const itemText =
          typeof item === 'string'
            ? item
            : [item.name, item.issuer, item.date].filter(Boolean).join(' - ');

        return (
          <Text key={listItemKey('list-item', item)} style={styles.listItem}>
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
