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
import aziroSymbol from '@/assets/png/aziroSymbol.png';
import { DOCUMENT_STYLE } from '@/constants';

/**
 * Convert documentData to DOCX Document with header (includes logo)
 * This mirrors the same logic used in GenericDocumentTemplate
 * @param {Object} documentData - The document data structure
 * @returns {Promise<import('docx').Document>} DOCX Document object with header
 */
export const convertDataToDocxWithHeader = async (documentData) => {
  // Get paragraphs
  const paragraphs = convertDataToDocxParagraphs(documentData);

  // Get logo source - use from documentData header or default aziroSymbol (same as template)
  const logoSrc = documentData.header?.logo || aziroSymbol;

  // Convert logo to base64 if needed
  let logoBase64 = logoSrc;
  if (logoSrc && !logoSrc.startsWith('data:')) {
    try {
      const response = await fetch(logoSrc);
      const blob = await response.blob();
      logoBase64 = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    } catch (err) {
      console.warn('Failed to fetch logo for DOCX header:', err);
      logoBase64 = null;
    }
  }

  // Create header with logo and horizontal line (same as visible in preview)
  // Logo size: 64x64 pixels (matching h-12 w-12 in Tailwind = 48px, scaled up for better DOCX rendering)
  const headerConfig = logoBase64
    ? {
        default: new Header({
          children: [
            new Paragraph({
              children: [
                new ImageRun({
                  data: logoBase64,
                  transformation: {
                    width: 60,
                    height: 60,
                  },
                }),
              ],
              alignment: AlignmentType.LEFT,
              spacing: { after: 200 },
              border: {
                bottom: {
                  color: DOCUMENT_STYLE.headerBorder,
                  space: 10,
                  style: BorderStyle.SINGLE,
                  size: 10,
                },
              },
            }),
          ],
        }),
      }
    : undefined;

  // Create DOCX document with header only (no footer)
  return new Document({
    sections: [
      {
        properties: {},
        headers: headerConfig,
        children: paragraphs,
      },
    ],
  });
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
          size: 32,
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
            size: 20,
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
                size: 24,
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
                  new TextRun({ text: `${key}: `, bold: true }),
                  new TextRun({ text: String(value) }),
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
            text: data,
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
              size: 22,
            }),
          ];

          if (item.organization) {
            titleChildren.push(
              new TextRun({
                text: ' @ ',
                bold: true,
                size: 22,
                color: '05339C', // Blue color matching section titles
              }),
              new TextRun({
                text: item.organization,
                bold: true,
                size: 22,
                color: '05339C', // Blue color matching section titles
              })
            );
          }

          if (item.startDate || item.endDate) {
            const dateRange = [item.startDate, item.endDate].filter(Boolean).join(' - ');
            titleChildren.push(
              new TextRun({
                text: ` (${dateRange})`,
                size: 22,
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
                text: item.description,
                spacing: { after: 100 },
              })
            );
          }

          // Highlights as bullet points
          if (item.highlights && item.highlights.length > 0) {
            item.highlights.forEach((highlight) => {
              paragraphs.push(
                new Paragraph({
                  children: [new TextRun({ text: `• ${highlight}` })],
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
        paragraphs.push(
          new Paragraph({
            text: data.join(', '),
            spacing: { after: 150 },
          })
        );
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
              children: [new TextRun({ text: `• ${itemText}` })],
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
                    size: 20,
                  }),
                ],
                spacing: { before: 150, after: 100 },
              })
            );
          }

          if (card.description) {
            paragraphs.push(
              new Paragraph({
                text: card.description,
                spacing: { after: 100 },
              })
            );
          }

          if (card.tags && card.tags.length > 0) {
            paragraphs.push(
              new Paragraph({
                text: `Tags: ${card.tags.join(', ')}`,
                spacing: { after: 100 },
              })
            );
          }

          if (card.metadata) {
            Object.entries(card.metadata).forEach(([key, value]) => {
              paragraphs.push(
                new Paragraph({
                  children: [
                    new TextRun({ text: `${key}: `, bold: true }),
                    new TextRun({ text: String(value) }),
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

// Sanitize and truncate fileName to prevent rendering issues
export const sanitizeFileName = (name) => {
  if (!name) return 'document.pdf';

  // Remove potentially harmful characters (keep alphanumeric, spaces, dots, dashes, underscores)
  let sanitized = name.replace(/[^a-zA-Z0-9.\-_ ]/g, '_');

  // Truncate if too long (max 50 characters, preserve extension)
  if (sanitized.length > 50) {
    const extMatch = sanitized.match(/\.[^.]+$/);
    const ext = extMatch ? extMatch[0] : '';
    const nameWithoutExt = sanitized.substring(0, sanitized.length - ext.length);
    sanitized = nameWithoutExt.substring(0, 47 - ext.length) + '...' + ext;
  }

  return sanitized;
};
