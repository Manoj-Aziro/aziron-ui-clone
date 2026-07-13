import PropTypes from 'prop-types';

/**
 * Generic Document Template (HTML Preview)
 * Renders any document based on sections array with different types
 * Supports: keyValue, paragraph, timeline, tags, list, cards
 */
export default function professionalTemplate({ documentData, styleConfig }) {
  if (!documentData?.sections) return null;

  const { sections, metadata } = documentData;

  // Extract contact information from the contact section (can be 'contact' or 'personal-info')
  const contactSection = sections.find(
    (section) => section.id === 'contact' && section.type === 'keyValue'
  );
  const contactData = contactSection?.data || {};

  return (
    <div className={styleConfig.content} data-testid="resume-template-professional">
      {/* Name Header */}
      <div className={styleConfig.nameSection}>
        <h1 className={styleConfig.name} data-testid="resume-header-name">
          {contactData.Name?.toUpperCase() || metadata?.author?.toUpperCase() || 'JOHN DOE'}
        </h1>
      </div>

      {/* Render all sections including contact */}
      {sections
        .filter((section) => section.visible !== false)
        .map((section) => (
          <div
            key={section.id}
            className={styleConfig.section}
            data-testid={`resume-section-${section.id}`}
          >
            {section.title && (
              <h2
                className={styleConfig.sectionTitle}
                data-testid={`resume-section-heading-${section.id}`}
              >
                {section.title}
              </h2>
            )}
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
      return <p className={styleConfig.baseText}>Unsupported section type: {type}</p>;
  }
}

/**
 * Render key-value pairs
 */
function renderKeyValue(data, styleConfig) {
  if (!data || typeof data !== 'object') return null;

  return (
    <div className={styleConfig.keyValueContainer} data-testid="resume-kv-container">
      {Object.entries(data).map(([key, value]) => {
        if (!value) return null;
        return (
          <p key={key} className={styleConfig.baseText} data-testid={`resume-kv-row-${key}`}>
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
  return (
    <p className={styleConfig.paragraph} data-testid="resume-paragraph">
      {data}
    </p>
  );
}

/**
 * Render timeline items (experience, education, etc.)
 */
function renderTimeline(data, styleConfig) {
  if (!Array.isArray(data)) return null;

  return (
    <div className={styleConfig.timelineContainer} data-testid="resume-timeline">
      {data.map((item, index) => {
        return (
          <div
            key={getTimelineItemKey(item, index)}
            className={styleConfig.timelineItem}
            data-testid={`resume-timeline-entry-${index}`}
          >
            {/* Title with organization and date on same line */}
            <div>
              <h3
                className={styleConfig.timelineTitle}
                style={{ display: 'inline-block', margin: 0 }}
              >
                {item.title}
              </h3>
              <div className="inline-block">&nbsp;at&nbsp;</div>
              {item.organization && (
                <h3
                  className={styleConfig.timelineOrganization}
                  style={{ display: 'inline-block', margin: 0 }}
                >
                  {item.organization}
                </h3>
              )}
              {(item.startDate || item.endDate) && (
                <span className={styleConfig.timelineDate}>
                  {' ('}
                  {item.startDate}
                  {item.endDate && ` - ${item.endDate}`}
                  {')'}
                </span>
              )}
            </div>
            {item.description && (
              <p className={styleConfig.timelineDescription}>{item.description}</p>
            )}
            {item.highlights && item.highlights.length > 0 && (
              <ul className={styleConfig.list}>
                {item.highlights.map((highlight, highlightIndex) => (
                  <li
                    key={getValueKey('highlight', highlight, highlightIndex)}
                    className={styleConfig.listItem}
                  >
                    {highlight}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Render tags/chips with grouping support
 */
function renderTags(data, styleConfig) {
  if (!Array.isArray(data)) return null;

  // Check if data is array of objects with title and highlights (grouped format)
  const isGrouped = data.length > 0 && typeof data[0] === 'object' && data[0].highlights;

  if (isGrouped) {
    return (
      <div className={styleConfig.tagsGroupContainer} data-testid="resume-tags-grouped">
        {data.map((group, index) => (
          <p
            key={getTagGroupKey(group, index)}
            className={styleConfig.baseText}
            data-testid={`resume-tag-group-${index}`}
          >
            <strong>{group.title}:</strong> {group.highlights.join(', ')}
          </p>
        ))}
      </div>
    );
  }

  // Fallback: render as simple comma-separated list
  return (
    <p className={styleConfig.baseText} data-testid="resume-tags-inline">
      {data.join(', ')}
    </p>
  );
}

/**
 * Render simple list items
 */
function renderList(data, styleConfig) {
  if (!Array.isArray(data)) return null;

  return (
    <ul className={styleConfig.list} data-testid="resume-list">
      {data.map((item, index) => (
        <li
          key={getListItemKey(item, index)}
          className={styleConfig.listItem}
          data-testid={`resume-list-item-${index}`}
        >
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
    <div className={styleConfig.cardsContainer} data-testid="resume-cards">
      {data.map((card, index) => {
        return (
          <div
            key={getCardKey(card, index)}
            className={styleConfig.card}
            data-testid={`resume-card-${index}`}
          >
            {card.title && <h4 className={styleConfig.cardTitle}>{card.title}</h4>}
            {card.description && <p className={styleConfig.baseText}>{card.description}</p>}
            {card.tags && card.tags.length > 0 && (
              <div className={styleConfig.tagsContainer}>
                {card.tags.map((tag, tagIndex) => (
                  <span key={getValueKey('tag', tag, tagIndex)} className={styleConfig.tag}>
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
        );
      })}
    </div>
  );
}

function getTimelineItemKey(item, index) {
  return buildStableKey(
    'timeline',
    [item?.id, item?.title, item?.organization, item?.startDate, item?.endDate],
    index
  );
}

function getTagGroupKey(group, index) {
  return buildStableKey('tag-group', [group?.id, group?.title], index);
}

function getListItemKey(item, index) {
  if (typeof item !== 'object' || item === null) {
    return getValueKey('list-item', item, index);
  }

  return buildStableKey('list-item', [item.id, item.name, item.issuer, item.date], index);
}

function getCardKey(card, index) {
  return buildStableKey('card', [card?.id, card?.title], index);
}

function getValueKey(prefix, value, index) {
  return buildStableKey(prefix, [value], index);
}

function buildStableKey(prefix, parts, index) {
  const keyParts = parts.filter((part) => part !== null && part !== undefined && part !== '');

  if (keyParts.length === 0) {
    keyParts.push(index);
  }

  return `${prefix}-${keyParts.map(stringifyKeyPart).join('-')}-${index}`;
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

professionalTemplate.propTypes = {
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
