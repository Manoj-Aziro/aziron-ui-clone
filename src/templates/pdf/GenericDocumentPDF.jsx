import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import PropTypes from 'prop-types';

/**
 * Generic Document PDF Template
 * Renders any document as PDF based on sections array
 * Supports: keyValue, paragraph, timeline, tags, list, cards
 */

const styles = StyleSheet.create({
    page: {
        width: '100%',
        height: '100%',
        paddingTop: 140,
        paddingBottom: 60,
        paddingHorizontal: 40,
        fontSize: 12,
        fontFamily: 'Helvetica',
        color: '#374151', // gray-700
        flexDirection: 'column',
    },
    header: {
        position: 'absolute',
        top: 40,
        left: 40,
        right: 40,
        height: 112, // 96px logo + 16px padding
        paddingBottom: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#D1D5DB',
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    logo: {
        width: 96,
        height: 96,
    },
    footer: {
        position: 'absolute',
        bottom: 20,
        left: 40,
        right: 40,
        height: 20,
        textAlign: 'right',
        fontSize: 10,
        color: '#6B7280',
    },
    contentContainer: {
        width: '100%',
        minHeight: 600,
        flexGrow: 1,
    },
    section: {
        marginBottom: 24,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        marginTop: 16,
        marginBottom: 12,
        color: '#05339C', // Blue color matching HTML
        borderBottomWidth: 1,
        borderBottomColor: '#D1D5DB',
        paddingBottom: 6,
        lineHeight: 1.3,
    },
    text: {
        fontSize: 12,
        marginBottom: 6,
        color: '#374151', // gray-700
        lineHeight: 1.8,
    },
    paragraph: {
        fontSize: 12,
        marginBottom: 12,
        textAlign: 'justify',
        lineHeight: 1.8,
        color: '#374151', // gray-700
    },
    keyValueContainer: {
        marginBottom: 8,
    },
    timelineContainer: {
        marginTop: 4,
    },
    timelineItem: {
        marginBottom: 20,
    },
    timelineTitle: {
        fontSize: 12,
        fontWeight: 'bold',
        marginBottom: 4,
        color: '#111827', // gray-900
        lineHeight: 1.4,
    },
    timelineOrganization: {
        fontSize: 12,
        color: '#4B5563', // gray-600
        marginBottom: 4,
        lineHeight: 1.4,
    },
    timelineDate: {
        fontSize: 10,
        color: '#6B7280', // gray-500
        fontStyle: 'italic',
        marginBottom: 8,
        lineHeight: 1.4,
    },
    list: {
        marginLeft: 20,
        marginTop: 8,
    },
    listItem: {
        fontSize: 12,
        marginBottom: 6,
        color: '#374151', // gray-700
        lineHeight: 1.8,
    },
    tagsContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginTop: 12,
        gap: 8,
    },
    tag: {
        fontSize: 10,
        backgroundColor: '#F3F4F6', // gray-100
        color: '#374151', // gray-700
        paddingVertical: 6,
        paddingHorizontal: 12,
        marginRight: 8,
        marginBottom: 8,
        borderRadius: 4,
        lineHeight: 1.2,
    },
    cardsContainer: {
        marginTop: 8,
    },
    card: {
        marginBottom: 16,
        padding: 16,
        backgroundColor: '#F9FAFB', // gray-50
        borderRadius: 4,
    },
    cardTitle: {
        fontSize: 12,
        fontWeight: 'bold',
        marginBottom: 6,
        color: '#111827', // gray-900
        lineHeight: 1.4,
    },
    cardDescription: {
        fontSize: 12,
        color: '#374151', // gray-700
        marginBottom: 8,
        lineHeight: 1.8,
    },
    cardMetadata: {
        marginTop: 8,
        fontSize: 10,
        color: '#4B5563', // gray-600
        lineHeight: 1.4,
    },
    strong: {
        fontWeight: 'bold',
        color: '#111827', // gray-900
    },
});

export default function GenericDocumentPDF({ documentData }) {
    if (!documentData || !documentData.sections) return null;

    const { metadata, sections, header } = documentData;

    // Group sections into pages (simple approach - all sections on one page for now)
    // In a real implementation, you would calculate page breaks based on content height
    const pageGroups = [sections.filter((section) => section.visible !== false)];

    return (
        <Document>
            {pageGroups.map((pageSections, pageIndex) => (
                <Page key={pageIndex} size="A4" style={styles.page} wrap>
                    {/* Header with Logo */}
                    <View style={styles.header} fixed>
                        {header?.logo && <Image src={header.logo} style={styles.logo} />}
                    </View>

                    {/* Page Content */}
                    <View style={styles.contentContainer}>
                        {/* Document Title from metadata (only on first page) */}
                        {pageIndex === 0 && metadata?.title && (
                            <View style={{ marginBottom: 20, marginTop: 0 }}>
                                <Text style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 4 }}>
                                    {metadata.title}
                                </Text>
                                {metadata.author && (
                                    <Text style={{ fontSize: 10, color: '#666666' }}>By {metadata.author}</Text>
                                )}
                            </View>
                        )}

                        {/* Render sections for this page */}
                        {pageSections.map((section) => (
                            <View key={section.id} style={styles.section} wrap={false}>
                                {section.title && <Text style={styles.sectionTitle}>{section.title}</Text>}
                                {renderSectionContent(section)}
                            </View>
                        ))}
                    </View>

                    {/* Footer with Page Numbers */}
                    <Text
                        style={styles.footer}
                        fixed
                        render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
                    />
                </Page>
            ))}
        </Document>
    );
}

/**
 * Render section content based on type
 */
function renderSectionContent(section) {
    const { type, data } = section;

    switch (type) {
        case 'keyValue':
            return renderKeyValue(data);
        case 'paragraph':
            return renderParagraph(data);
        case 'timeline':
            return renderTimeline(data);
        case 'tags':
            return renderTags(data);
        case 'list':
            return renderList(data);
        case 'cards':
            return renderCards(data);
        default:
            return <Text style={styles.text}>Unsupported section type: {type}</Text>;
    }
}

/**
 * Render key-value pairs
 */
function renderKeyValue(data) {
    if (!data || typeof data !== 'object') return null;

    return (
        <View style={styles.keyValueContainer}>
            {Object.entries(data).map(([key, value]) => {
                if (!value) return null;
                return (
                    <Text key={key} style={styles.text}>
                        <Text style={styles.strong}>{key}:</Text> {value}
                    </Text>
                );
            })}
        </View>
    );
}

/**
 * Render paragraph
 */
function renderParagraph(data) {
    if (!data || typeof data !== 'string') return null;
    return <Text style={styles.paragraph}>{data}</Text>;
}

/**
 * Render timeline items
 */
function renderTimeline(data) {
    if (!Array.isArray(data)) return null;

    return (
        <View style={styles.timelineContainer}>
            {data.map((item, index) => (
                <View key={index} style={styles.timelineItem}>
                    <Text style={styles.timelineTitle}>{item.title}</Text>
                    {item.organization && (
                        <Text style={styles.timelineOrganization}>
                            {item.organization}
                            {item.location && ` | ${item.location}`}
                        </Text>
                    )}
                    {(item.startDate || item.endDate) && (
                        <Text style={styles.timelineDate}>
                            {item.startDate} {item.endDate ? `- ${item.endDate}` : ''}
                        </Text>
                    )}
                    {item.description && (
                        <Text style={[styles.text, { marginBottom: 8, marginTop: 4 }]}>
                            {item.description}
                        </Text>
                    )}
                    {item.highlights && item.highlights.length > 0 && (
                        <View style={styles.list}>
                            {item.highlights.map((highlight, idx) => (
                                <Text key={idx} style={styles.listItem}>
                                    • {highlight}
                                </Text>
                            ))}
                        </View>
                    )}
                </View>
            ))}
        </View>
    );
}

/**
 * Render tags
 */
function renderTags(data) {
    if (!Array.isArray(data)) return null;

    return (
        <View style={styles.tagsContainer}>
            {data.map((tag, index) => (
                <Text key={index} style={styles.tag}>
                    {tag}
                </Text>
            ))}
        </View>
    );
}

/**
 * Render list
 */
function renderList(data) {
    if (!Array.isArray(data)) return null;

    return (
        <View style={styles.list}>
            {data.map((item, index) => (
                <Text key={index} style={styles.listItem}>
                    • {typeof item === 'object' ? (
                        <>
                            <Text style={styles.strong}>{item.name}</Text>
                            {item.issuer && <Text> - {item.issuer}</Text>}
                            {item.date && <Text> ({item.date})</Text>}
                        </>
                    ) : (
                        item
                    )}
                </Text>
            ))}
        </View>
    );
}

/**
 * Render cards
 */
function renderCards(data) {
    if (!Array.isArray(data)) return null;

    return (
        <View style={styles.cardsContainer}>
            {data.map((card, index) => (
                <View key={index} style={styles.card}>
                    {card.title && <Text style={styles.cardTitle}>{card.title}</Text>}
                    {card.description && <Text style={styles.cardDescription}>{card.description}</Text>}
                    {card.tags && card.tags.length > 0 && (
                        <View style={styles.tagsContainer}>
                            {card.tags.map((tag, idx) => (
                                <Text key={idx} style={styles.tag}>
                                    {tag}
                                </Text>
                            ))}
                        </View>
                    )}
                    {card.metadata && (
                        <View style={styles.cardMetadata}>
                            {Object.entries(card.metadata).map(([key, value]) => (
                                <Text key={key}>
                                    {key}: {value}
                                </Text>
                            ))}
                        </View>
                    )}
                </View>
            ))}
        </View>
    );
}

GenericDocumentPDF.propTypes = {
    documentData: PropTypes.shape({
        metadata: PropTypes.object,
        header: PropTypes.shape({
            logo: PropTypes.string,
            organizationName: PropTypes.string,
            tagline: PropTypes.string,
        }),
        sections: PropTypes.arrayOf(
            PropTypes.shape({
                id: PropTypes.string.isRequired,
                type: PropTypes.string.isRequired,
                title: PropTypes.string,
                visible: PropTypes.bool,
                data: PropTypes.any.isRequired,
            })
        ).isRequired,
    }).isRequired,
};
