import { Paragraph, TextRun, HeadingLevel, AlignmentType } from 'docx';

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

  // Add name as main heading
  const name = contactData.Name || metadata?.author || 'JOHN DOE';
  paragraphs.push(
    new Paragraph({
      children: [
        new TextRun({
          text: name.toUpperCase(),
          bold: true,
          size: 32,
          color: '05339C', // Blue color
        }),
      ],
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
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
      // Add section title
      if (section.title) {
        paragraphs.push(
          new Paragraph({
            children: [
              new TextRun({
                text: section.title,
                bold: true,
                size: 24,
                color: '1F2937',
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
          // Timeline item title with organization and date
          const titleParts = [item.title];
          if (item.organization) titleParts.push(`@ ${item.organization}`);
          if (item.startDate || item.endDate) {
            const dateRange = [item.startDate, item.endDate].filter(Boolean).join(' - ');
            titleParts.push(`(${dateRange})`);
          }

          paragraphs.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: titleParts.join(' '),
                  bold: true,
                  size: 22,
                }),
              ],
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
            text: data.join(' • '),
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
