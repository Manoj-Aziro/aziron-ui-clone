import PropTypes from 'prop-types';

/**
 * Dynamic Resume Template Component
 * Renders resume sections dynamically based on the data structure provided
 */

// Helper function to check if a value exists and is not empty
const hasValue = (value) => {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return true;
};

// Helper function to format field names (convert snake_case to Title Case)
const formatFieldName = (fieldName) => {
  return fieldName
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

// Render a simple value (string, number, etc.)
const renderValue = (value, className) => {
  if (!hasValue(value)) return null;
  return <p className={className}>{value}</p>;
};

// Render an object as key-value pairs
const renderObject = (obj, textClassName) => {
  if (!hasValue(obj)) return null;

  return Object.entries(obj).map(([key, value]) => {
    if (!hasValue(value)) return null;

    return (
      <p key={key} className={textClassName}>
        <strong>{formatFieldName(key)}:</strong> {value}
      </p>
    );
  });
};

// Render an array of items
const renderArray = (arr, textClassName, listItemClassName) => {
  if (!hasValue(arr)) return null;

  return arr.map((item, idx) => {
    // If item is a simple value (string, number)
    if (typeof item !== 'object') {
      return (
        <p key={idx} className={textClassName}>
          {item}
        </p>
      );
    }

    // If item is an object, render it as a subsection
    return (
      <div key={idx} className="mb-2">
        {Object.entries(item).map(([key, value]) => {
          if (!hasValue(value)) return null;

          // Handle nested arrays (like responsibilities, achievements, etc.)
          if (Array.isArray(value)) {
            return (
              <div key={key}>
                {value.length > 1 ? (
                  <ul className={listItemClassName}>
                    {value.map((v, i) => (
                      <li key={i}>{v}</li>
                    ))}
                  </ul>
                ) : (
                  <p className={textClassName}>{value[0]}</p>
                )}
              </div>
            );
          }

          // Handle nested objects
          if (typeof value === 'object' && value !== null) {
            return (
              <div key={key}>
                <p className={textClassName}>
                  <strong>{formatFieldName(key)}:</strong>
                </p>
                {renderObject(value, textClassName)}
              </div>
            );
          }

          // Handle simple values with special formatting for common fields
          const isMainField = ['position', 'title', 'degree', 'company', 'institution', 'name'].includes(key.toLowerCase());

          return (
            <p key={key} className={textClassName}>
              {isMainField ? (
                <strong>{value}</strong>
              ) : (
                <>
                  <strong>{formatFieldName(key)}:</strong> {value}
                </>
              )}
            </p>
          );
        })}
      </div>
    );
  });
};

// Main render function for any section
const renderSection = (data, styleConfig) => {
  const { text, listItem } = styleConfig;

  // Handle null/undefined
  if (!hasValue(data)) return null;

  // Handle arrays
  if (Array.isArray(data)) {
    return renderArray(data, text, listItem);
  }

  // Handle objects (like technical_skills with key-value pairs)
  if (typeof data === 'object' && data !== null) {
    return renderObject(data, text);
  }

  // Handle simple values (strings, numbers)
  return renderValue(data, text);
};

export function ResumeTemplate({ resumeData, styleConfig, containerRef }) {
  if (!resumeData || !styleConfig) {
    return null;
  }

  return (
    <div ref={containerRef} className="absolute top-[-9999px] left-0 opacity-0">
      {Object.entries(resumeData).map(([sectionKey, sectionData]) => {
        // Skip if section has no data
        if (!hasValue(sectionData)) return null;

        // Check if this is the personal info/header section
        const isPersonalInfo = sectionKey.toLowerCase().includes('personal') ||
                               sectionKey.toLowerCase().includes('contact') ||
                               sectionKey === 'name';

        // Check if this is a summary/objective section (no header needed, just content)
        const isSummary = sectionKey.toLowerCase().includes('summary') ||
                         sectionKey.toLowerCase().includes('objective');

        return (
          <section key={sectionKey} className={styleConfig.sectionSpacing}>
            {/* Render name as h1 for personal info section */}
            {isPersonalInfo && typeof sectionData === 'object' && sectionData.name && (
              <h1 className={styleConfig.name}>{sectionData.name}</h1>
            )}

            {/* Render section header for non-personal sections */}
            {!isPersonalInfo && !isSummary && (
              <h2 className={styleConfig.subHeader}>{formatFieldName(sectionKey)}</h2>
            )}

            {/* Render section header for summary sections */}
            {isSummary && (
              <h2 className={styleConfig.subHeader}>{formatFieldName(sectionKey)}</h2>
            )}

            {/* Render section content */}
            {isPersonalInfo && typeof sectionData === 'object' ? (
              // Render personal info fields (excluding name which was already rendered)
              Object.entries(sectionData).map(([key, value]) => {
                if (!hasValue(value) || key === 'name') return null;
                return (
                  <p key={key} className={styleConfig.text}>
                    {value}
                  </p>
                );
              })
            ) : (
              renderSection(sectionData, styleConfig)
            )}
          </section>
        );
      })}
    </div>
  );
}

ResumeTemplate.propTypes = {
  resumeData: PropTypes.object,
  styleConfig: PropTypes.shape({
    name: PropTypes.string,
    subHeader: PropTypes.string,
    text: PropTypes.string,
    listItem: PropTypes.string,
    sectionSpacing: PropTypes.string,
  }),
  containerRef: PropTypes.oneOfType([PropTypes.func, PropTypes.object]),
};
