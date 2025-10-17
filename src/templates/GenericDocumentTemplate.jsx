import PropTypes from 'prop-types';

/**
 * Generic Document Template (HTML Preview)
 * Renders any document based on sections array with different types
 * Supports: keyValue, paragraph, timeline, tags, list, cards
 */
export default function GenericDocumentTemplate({ documentData, styleConfig }) {
    if (!documentData || !documentData.sections) return null;

    const { sections, metadata } = documentData;

    // Extract contact information from the first section if it's keyValue type
    const contactSection = sections.find(section => section.id === 'personal-info' && section.type === 'keyValue');
    const contactData = contactSection?.data || {};

    return (
        <div className={styleConfig.content}>
            {/* Name and Contact Info Header */}
            <div className={styleConfig.nameSection}>
                {/* Name in large bold blue text */}
                <h1 className={styleConfig.name}>
                    {contactData.Name?.toUpperCase() || metadata?.author?.toUpperCase() || 'JOHN DOE'}
                </h1>

                {/* Contact Information */}
                <div className={styleConfig.contactInfo}>
                    {contactData.Email && (
                        <p className={styleConfig.contactItem}>{contactData.Email}</p>
                    )}
                    {contactData.Phone && (
                        <p className={styleConfig.contactItem}>{contactData.Phone}</p>
                    )}
                    {contactData.LinkedIn && (
                        <p className={styleConfig.contactItem}>{contactData.LinkedIn}</p>
                    )}
                </div>
            </div>

            {/* Render sections (skip contact info section as it's in header) */}
            {sections
                .filter((section) => section.visible !== false && section.id !== 'personal-info')
                .map((section) => (
                    <div key={section.id} className={styleConfig.section}>
                        {section.title && <h2 className={styleConfig.sectionTitle}>{section.title}</h2>}
                        {renderSectionContent(section, styleConfig)}
                    </div>
                ))}
        </div>
    );
}

/**
 * Render section content based on its type
 */
function renderSectionContent(section, styleConfig) {
    const { type, data } = section;

    switch (type) {
        case 'keyValue':
            return renderKeyValue(data, styleConfig);
        case 'paragraph':
            return renderParagraph(data, styleConfig);
        case 'timeline':
            return renderTimeline(data, styleConfig);
        case 'tags':
            return renderTags(data, styleConfig);
        case 'list':
            return renderList(data, styleConfig);
        case 'cards':
            return renderCards(data, styleConfig);
        default:
            return <p className={styleConfig.text}>Unsupported section type: {type}</p>;
    }
}

/**
 * Render key-value pairs
 */
function renderKeyValue(data, styleConfig) {
    if (!data || typeof data !== 'object') return null;

    return (
        <div className={styleConfig.keyValueContainer}>
            {Object.entries(data).map(([key, value]) => {
                if (!value) return null;
                return (
                    <p key={key} className={styleConfig.text}>
                        <strong>{key}:</strong> {value}
                    </p>
                );
            })}
        </div>
    );
}

/**
 * Render paragraph text
 */
function renderParagraph(data, styleConfig) {
    if (!data || typeof data !== 'string') return null;
    return <p className={styleConfig.paragraph}>{data}</p>;
}

/**
 * Render timeline items (experience, education, etc.)
 */
function renderTimeline(data, styleConfig) {
    if (!Array.isArray(data)) return null;

    return (
        <div className={styleConfig.timelineContainer}>
            {data.map((item, index) => (
                <div key={index} className={styleConfig.timelineItem}>
                    {/* Title with organization and date on same line */}
                    <h3 className={styleConfig.timelineTitle}>
                        {item.title}
                        {item.organization && (
                            <span className={styleConfig.timelineOrganization}>
                                {' @ '}
                                {item.organization}
                            </span>
                        )}
                        {(item.startDate || item.endDate) && (
                            <span className={styleConfig.timelineDate}>
                                {' ('}
                                {item.startDate}
                                {item.endDate && ` - ${item.endDate}`}
                                {')'}
                            </span>
                        )}
                    </h3>
                    {item.description && <p className={styleConfig.timelineDescription}>{item.description}</p>}
                    {item.highlights && item.highlights.length > 0 && (
                        <ul className={styleConfig.list}>
                            {item.highlights.map((highlight, idx) => (
                                <li key={idx} className={styleConfig.listItem}>
                                    {highlight}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            ))}
        </div>
    );
}

/**
 * Render tags/chips
 */
function renderTags(data, styleConfig) {
    if (!Array.isArray(data)) return null;

    return (
        <div className={styleConfig.tagsContainer}>
            {data.map((tag, index) => (
                <span key={index} className={styleConfig.tag}>
                    {tag}
                </span>
            ))}
        </div>
    );
}

/**
 * Render simple list items
 */
function renderList(data, styleConfig) {
    if (!Array.isArray(data)) return null;

    return (
        <ul className={styleConfig.list}>
            {data.map((item, index) => (
                <li key={index} className={styleConfig.listItem}>
                    {typeof item === 'object' ? (
                        <>
                            <strong>{item.name}</strong>
                            {item.issuer && <span> - {item.issuer}</span>}
                            {item.date && <span> ({item.date})</span>}
                        </>
                    ) : (
                        item
                    )}
                </li>
            ))}
        </ul>
    );
}

/**
 * Render card items (projects, products, etc.)
 */
function renderCards(data, styleConfig) {
    if (!Array.isArray(data)) return null;

    return (
        <div className={styleConfig.cardsContainer}>
            {data.map((card, index) => (
                <div key={index} className={styleConfig.card}>
                    {card.title && <h4 className={styleConfig.cardTitle}>{card.title}</h4>}
                    {card.description && <p className={styleConfig.text}>{card.description}</p>}
                    {card.tags && card.tags.length > 0 && (
                        <div className={styleConfig.tagsContainer}>
                            {card.tags.map((tag, idx) => (
                                <span key={idx} className={styleConfig.tag}>
                                    {tag}
                                </span>
                            ))}
                        </div>
                    )}
                    {card.metadata && (
                        <div className={styleConfig.cardMetadata}>
                            {Object.entries(card.metadata).map(([key, value]) => (
                                <span key={key} className={styleConfig.cardMetadataItem}>
                                    {key}: {value}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}

GenericDocumentTemplate.propTypes = {
    documentData: PropTypes.shape({
        metadata: PropTypes.object,
        header: PropTypes.object,
        sections: PropTypes.arrayOf(
            PropTypes.shape({
                id: PropTypes.string.isRequired,
                type: PropTypes.string.isRequired,
                title: PropTypes.string,
                visible: PropTypes.bool,
                data: PropTypes.any.isRequired,
            })
        ).isRequired,
        footer: PropTypes.object,
    }).isRequired,
    styleConfig: PropTypes.object.isRequired,
};
