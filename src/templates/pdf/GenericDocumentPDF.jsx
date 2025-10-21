import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import PropTypes from 'prop-types';

/**
 * Generic Document PDF Template
 * Renders any document as PDF based on sections array
 * Supports: keyValue, paragraph, timeline, tags, list, cards
 */

const styles = StyleSheet.create({
    documentWrapper: {
        backgroundColor: '#f3f4f6', // bg-gray-100
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        paddingVertical: 20, // py-5
    },
    page: {
        width: 794, // w-[794px]
        backgroundColor: '#ffffff', // bg-white
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        paddingTop: 40, // p-[40px]
        paddingRight: 40,
        paddingBottom: 40,
        paddingLeft: 40,
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'Helvetica', // font-sans
        fontSize: 12, // text-[12pt]
        color: '#374151', // text-gray-700
        marginBottom: 20, // mb-5
        minHeight: 1122, // min-h-[1122px]
    },
    logoContainer: {
        marginBottom: 16, // mb-4
    },
    logo: {
        height: 96, // h-24 (24 * 4 = 96px)
        width: 96, // w-24
    },
    header: {
        marginBottom: 4, // mb-1
        paddingBottom: 16, // pb-4
        borderBottomWidth: 1,
        borderBottomColor: '#d1d5db', // border-gray-300
    },
    nameSection: {
        marginBottom: 20,
        marginTop: 0,
    },
    name: {
        fontSize: 36,
        fontFamily: 'Helvetica-Bold',
        color: '#05339C', // Blue color matching section titles
        marginBottom: 8,
        letterSpacing: 0.5,
    },
    contactInfo: {
        marginTop: 0,
    },
    contactItem: {
        fontSize: 12,
        color: '#374151',
        marginBottom: 3,
        lineHeight: 1.5,
    },
    content: {
        paddingVertical: 8, // py-2
    },
    section: {
        marginBottom: 16, // mb-6
    },
    sectionTitle: {
        fontSize: 18, // text-xl
        fontFamily: 'Helvetica-Bold', // font-semibold
        color: '#05339C', // text-[#05339C]
        marginTop: 0, // mt-4
        marginBottom: 8, // mb-2
        lineHeight: 1.3, // leading-relaxed
    },
    text: {
        color: '#374151', // text-gray-700
        marginBottom: 3, // mb-1
        lineHeight: 1.5, // leading-relaxed
    },
    paragraph: {
        color: '#374151', // text-gray-700
        marginBottom: 6, // mb-2
        lineHeight: 1.5, // leading-relaxed
        textAlign: 'justify', // text-justify
    },
    strong: {
        fontFamily: 'Helvetica-Bold',
    },
    keyValueContainer: {
        marginBottom: 8, // mb-2
    },
    timelineContainer: {
        // space-y-4 is handled by marginBottom on items
    },
    timelineItem: {
        marginBottom: 16, // mb-4
    },
    timelineHeader: {
        marginBottom: 4, // Space between header and description/highlights
    },
    timelineTitle: {
        fontFamily: 'Helvetica-Bold', // font-semibold
        color: '#111827', // text-gray-900
        fontSize: 12,
        marginBottom: 3,
        lineHeight: 1.4,
    },
    timelineOrganization: {
        fontFamily: 'Helvetica', // Regular weight
        color: '#111827', // text-gray-900
        fontSize: 12,
    },
    timelineDate: {
        fontFamily: 'Helvetica', // Regular weight
        color: '#111827', // text-gray-900
        fontSize: 12,
    },
    timelineDescription: {
        color: '#374151', // text-gray-700
        fontSize: 12,
        marginBottom: 4,
        lineHeight: 1.4,
    },
    list: {
        marginTop: 4, // Add space before list (space-y-1)
    },
    listItem: {
        paddingLeft: 16, // ps-4
        marginLeft: 16, // ml-4
        color: '#374151', // text-gray-700
        lineHeight: 1.625, // leading-relaxed
        marginBottom: 4, // space-y-1
        // list-disc would need custom bullet implementation
    },
    tagsContainer: {
        display: 'flex',
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8, // gap-2
        marginTop: 8, // mt-2
    },
    tag: {
        paddingHorizontal: 12, // px-3
        paddingVertical: 4, // py-1
        backgroundColor: '#f3f4f6', // bg-gray-100
        color: '#374151', // text-gray-700
        borderRadius: 4, // rounded
        fontSize: 10, // text-sm
    },
    cardsContainer: {
        // space-y-3 is handled by marginBottom on items
    },
    card: {
        padding: 16, // p-4
        backgroundColor: '#f9fafb', // bg-gray-50
        borderRadius: 4, // rounded
        marginBottom: 12, // space-y-3
    },
    cardTitle: {
        fontFamily: 'Helvetica-Bold', // font-semibold
        color: '#111827', // text-gray-900
        marginBottom: 4, // mb-1
    },
    cardMetadata: {
        display: 'flex',
        flexDirection: 'row',
        gap: 12, // gap-3
        marginTop: 8, // mt-2
        fontSize: 10, // text-sm
        color: '#4b5563', // text-gray-600
    },
    cardMetadataItem: {
        // No specific styles
    },
    footer: {
        position: 'absolute',
        bottom: 40, // bottom-[40px]
        left: 40, // left-[40px]
        right: 40, // right-[40px]
        textAlign: 'right', // text-right
        fontSize: 10, // text-[10pt]
        color: '#6b7280', // text-gray-500
    },
});

export default function GenericDocumentPDF({ documentData }) {
    if (!documentData || !documentData.sections) return null;

    const { metadata, sections, header } = documentData;

    // Group sections into pages (simple approach - all sections on one page for now)
    // In a real implementation, you would calculate page breaks based on content height
    const pageGroups = [sections.filter((section) => section.visible !== false)];

    // Extract contact information from the first section if it's keyValue type
    const contactSection = sections.find(section => section.id === 'personal-info' && section.type === 'keyValue');
    const contactData = contactSection?.data || {};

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
                        {/* Name and Contact Info Header (only on first page) */}
                        {pageIndex === 0 && (
                            <View style={styles.nameSection}>
                                {/* Name in large bold blue text */}
                                <Text style={styles.name}>
                                    {contactData.Name?.toUpperCase() || metadata?.author?.toUpperCase() || 'JOHN DOE'}
                                </Text>

                                {/* Contact Information */}
                                <View style={styles.contactInfo}>
                                    {contactData.Email && (
                                        <Text style={styles.contactItem}>{contactData.Email}</Text>
                                    )}
                                    {contactData.Phone && (
                                        <Text style={styles.contactItem}>{contactData.Phone}</Text>
                                    )}
                                    {contactData.LinkedIn && (
                                        <Text style={styles.contactItem}>{contactData.LinkedIn}</Text>
                                    )}
                                </View>
                            </View>
                        )}

                        {/* Render sections for this page (skip contact info section as it's in header) */}
                        {pageSections
                            .filter(section => section.id !== 'personal-info')
                            .map((section) => (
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
                    {/* Title with organization and date on same line */}
                    <Text style={styles.timelineTitle}>
                        {item.title}
                        {item.organization && (
                            <Text style={styles.timelineOrganization}>
                                {' @ '}
                                {item.organization}
                            </Text>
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

                    {item.description && (
                        <Text style={styles.timelineDescription}>{item.description}</Text>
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
                    {card.description && <Text style={styles.text}>{card.description}</Text>}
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
                                <Text key={key} style={styles.cardMetadataItem}>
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
