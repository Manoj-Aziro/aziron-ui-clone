import {
  Document,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Header,
  ImageRun,
  BorderStyle,
} from 'docx';
import PropTypes from 'prop-types';
import { DOCUMENT_STYLE } from '@/constants';
import aziroSymbol from '@/assets/png/aziroSymbol.png?inline';

/**
 * Professional DOCX Template (Download variant)
 * Generates a DOCX Document object for resume downloads
 * This is a template component that follows the same pattern as PDF templates
 */
export default async function professionalDlTemplate({ documentData }) {
  const paragraphs = convertDataToDocxParagraphs(documentData);

  // Load logo image as Uint8Array (required by docx library).
  // aziroSymbol is a data: URI in production builds (?inline) and a URL in
  // Vite dev-server builds. window.fetch() handles both forms correctly in
  // all modern browsers, returning the raw PNG bytes either way.
  const response = await window.fetch(aziroSymbol);
  const arrayBuffer = await response.arrayBuffer();
  const imageData = new Uint8Array(arrayBuffer);

  return new Document({
    background: {
      color: 'FFFFFF', // White background (MS Word default)
    },
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                children: [
                  new ImageRun({
                    type: 'png',
                    data: imageData,
                    transformation: {
                      width: 60,
                      height: 60,
                    },
                  }),
                ],
                border: {
                  bottom: {
                    color: DOCUMENT_STYLE.headerBorder,
                    space: 10,
                    style: BorderStyle.SINGLE,
                    size: 10,
                  },
                },
                spacing: {
                  after: 200,
                },
              }),
            ],
          }),
        },
        children: paragraphs,
      },
    ],
  });
}

professionalDlTemplate.propTypes = {
  documentData: PropTypes.shape({
    metadata: PropTypes.object,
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

/**
 * Convert documentData to DOCX paragraphs with proper formatting
 * @param {Object} documentData - The document data structure
 * @returns {Array} Array of DOCX Paragraph objects
 */
export const convertDataToDocxParagraphs = (documentData) => {
  const paragraphs = [];

  if (!documentData || !documentData.sections) {
    return [new Paragraph({ text: 'No content available' })];
  }

  const { sections, metadata } = documentData;

  // Extract contact information for header
  const contactSection = sections.find(
    (section) => section.id === 'personal-info' && section.type === 'keyValue'
  );
  const contactData = contactSection?.data || {};

  // Add name as main heading (left-aligned like PDF)
  const name = contactData.Name || metadata?.author || 'JOHN DOE';
  paragraphs.push(
    new Paragraph({
      children: [
        new TextRun({
          text: name.toUpperCase(),
          bold: true,
          size: 36, // 18pt in half-points
          font: 'Calibri',
          color: `${DOCUMENT_STYLE.titleColor}`, // Blue color matching PDF
        }),
      ],
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.LEFT,
      spacing: { after: 200 },
    })
  );

  // Add contact information
  const contactInfo = [];
  if (contactData.Email) contactInfo.push(contactData.Email);
  if (contactData.Phone) contactInfo.push(contactData.Phone);
  if (contactData.LinkedIn) contactInfo.push(contactData.LinkedIn);
  if (contactData.Location) contactInfo.push(contactData.Location);

  if (contactInfo.length > 0) {
    paragraphs.push(
      new Paragraph({
        children: [
          new TextRun({
            text: contactInfo.join(' | '),
            size: 20, // 10pt in half-points
            font: 'Calibri',
          }),
        ],
        alignment: AlignmentType.CENTER,
        spacing: { after: 300 },
      })
    );
  }

  // Process sections (skip personal-info as it's already in header)
  sections
    .filter((section) => section.visible !== false && section.id !== 'personal-info')
    .forEach((section) => {
      // Add section title (blue color matching PDF)
      if (section.title) {
        paragraphs.push(
          new Paragraph({
            children: [
              new TextRun({
                text: section.title,
                bold: true,
                size: 26, // 13pt in half-points
                font: 'Calibri',
                color: `${DOCUMENT_STYLE.titleColor}`, // Blue color matching PDF
              }),
            ],
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 100 },
          })
        );
      }

      // Add section content based on type
      const sectionParagraphs = convertSectionToDocx(section);
      paragraphs.push(...sectionParagraphs);
    });

  return paragraphs;
};

/**
 * Convert section data to DOCX paragraphs based on section type
 * @param {Object} section - Section object with type and data
 * @returns {Array} Array of DOCX Paragraph objects
 */
export const convertSectionToDocx = (section) => {
  const { type, data } = section;
  const paragraphs = [];

  switch (type) {
    case 'keyValue':
      if (data && typeof data === 'object') {
        Object.entries(data).forEach(([key, value]) => {
          if (value) {
            paragraphs.push(
              new Paragraph({
                children: [
                  new TextRun({ text: `${key}: `, bold: true, size: 22, font: 'Calibri' }),
                  new TextRun({ text: String(value), size: 22, font: 'Calibri' }),
                ],
                spacing: { after: 100 },
              })
            );
          }
        });
      }
      break;

    case 'paragraph':
      if (data && typeof data === 'string') {
        paragraphs.push(
          new Paragraph({
            children: [
              new TextRun({
                text: data,
                size: 22, // 11pt in half-points
                font: 'Calibri',
              }),
            ],
            spacing: { after: 150 },
          })
        );
      }
      break;

    case 'timeline':
      if (Array.isArray(data)) {
        data.forEach((item) => {
          // Timeline item title with organization and date (organization in blue and bold)
          const titleChildren = [
            new TextRun({
              text: item.title,
              bold: true,
              size: 22, // 11pt in half-points
              font: 'Calibri',
            }),
          ];

          if (item.organization) {
            titleChildren.push(
              new TextRun({
                text: ' at ',
                size: 22, // 11pt in half-points
                font: 'Calibri',
              }),
              new TextRun({
                text: item.organization,
                bold: true,
                size: 22, // 11pt in half-points
                font: 'Calibri',
                color: '05339C', // Blue color matching section titles (no # prefix for docx library)
              })
            );
          }

          if (item.startDate || item.endDate) {
            const dateRange = [item.startDate, item.endDate].filter(Boolean).join(' - ');
            titleChildren.push(
              new TextRun({
                text: ` (${dateRange})`,
                size: 20, // 10pt in half-points
                font: 'Calibri',
              })
            );
          }

          paragraphs.push(
            new Paragraph({
              children: titleChildren,
              spacing: { before: 150, after: 100 },
            })
          );

          // Description
          if (item.description) {
            paragraphs.push(
              new Paragraph({
                children: [
                  new TextRun({
                    text: item.description,
                    size: 22, // 11pt in half-points
                    font: 'Calibri',
                  }),
                ],
                spacing: { after: 100 },
              })
            );
          }

          // Highlights as bullet points
          if (item.highlights && item.highlights.length > 0) {
            item.highlights.forEach((highlight) => {
              paragraphs.push(
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `• ${highlight}`,
                      size: 22, // 11pt in half-points
                      font: 'Calibri',
                    }),
                  ],
                  spacing: { after: 80 },
                  indent: { left: 360 },
                })
              );
            });
          }
        });
      }
      break;

    case 'tags':
      if (Array.isArray(data)) {
        // Check if data is array of objects with title and highlights (grouped format)
        const isGrouped = data.length > 0 && typeof data[0] === 'object' && data[0].highlights;

        if (isGrouped) {
          // Render grouped tags with titles
          data.forEach((group) => {
            if (group.title) {
              paragraphs.push(
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `${group.title}: `,
                      size: 22, // 11pt in half-points
                      font: 'Calibri',
                      bold: true,
                    }),
                    new TextRun({
                      text: group.highlights.join(', '),
                      size: 22,
                      font: 'Calibri',
                    }),
                  ],
                  spacing: { after: 25 },
                })
              );
            } else {
              paragraphs.push(
                new Paragraph({
                  children: [
                    new TextRun({
                      text: group.highlights.join(', '),
                      size: 22,
                      font: 'Calibri',
                    }),
                  ],
                  spacing: { after: 25 },
                })
              );
            }
          });
        } else {
          // Fallback: render as simple comma-separated list
          paragraphs.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: data.join(', '),
                  size: 22, // 11pt in half-points
                  font: 'Calibri',
                }),
              ],
              spacing: { after: 150 },
            })
          );
        }
      }
      break;

    case 'list':
      if (Array.isArray(data)) {
        data.forEach((item) => {
          let itemText;
          if (typeof item === 'object') {
            const parts = [item.name];
            if (item.issuer) parts.push(`- ${item.issuer}`);
            if (item.date) parts.push(`(${item.date})`);
            itemText = parts.join(' ');
          } else {
            itemText = String(item);
          }

          paragraphs.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: `• ${itemText}`,
                  size: 22, // 11pt in half-points
                  font: 'Calibri',
                }),
              ],
              spacing: { after: 80 },
              indent: { left: 360 },
            })
          );
        });
      }
      break;

    case 'cards':
      if (Array.isArray(data)) {
        data.forEach((card) => {
          if (card.title) {
            paragraphs.push(
              new Paragraph({
                children: [
                  new TextRun({
                    text: card.title,
                    bold: true,
                    size: 20, // 10pt in half-points
                    font: 'Calibri',
                  }),
                ],
                spacing: { before: 150, after: 100 },
              })
            );
          }

          if (card.description) {
            paragraphs.push(
              new Paragraph({
                children: [
                  new TextRun({
                    text: card.description,
                    size: 22, // 11pt in half-points
                    font: 'Calibri',
                  }),
                ],
                spacing: { after: 100 },
              })
            );
          }

          if (card.tags && card.tags.length > 0) {
            paragraphs.push(
              new Paragraph({
                children: [
                  new TextRun({
                    text: `Tags: ${card.tags.join(', ')}`,
                    size: 22, // 11pt in half-points
                    font: 'Calibri',
                  }),
                ],
                spacing: { after: 100 },
              })
            );
          }

          if (card.metadata) {
            Object.entries(card.metadata).forEach(([key, value]) => {
              paragraphs.push(
                new Paragraph({
                  children: [
                    new TextRun({ text: `${key}: `, bold: true, size: 22, font: 'Calibri' }),
                    new TextRun({ text: String(value), size: 22, font: 'Calibri' }),
                  ],
                  spacing: { after: 80 },
                })
              );
            });
          }
        });
      }
      break;

    default:
      paragraphs.push(
        new Paragraph({
          text: `Unsupported section type: ${type}`,
          spacing: { after: 150 },
        })
      );
  }

  return paragraphs;
};
