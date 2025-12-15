// Common style fragments for reusability
const COMMON_FONT = 'font-[Calibri,sans-serif]';
const COMMON_LEADING = 'leading-[1.15]';
const TEXT_11PT = 'text-[11pt]';
const TEXT_GRAY_700 = 'text-gray-700';
const MARGIN_BOTTOM_10PT = 'mb-[10pt]';

// Base text style (most common combination)
const BASE_TEXT_STYLE = `${TEXT_11PT} ${TEXT_GRAY_700} ${MARGIN_BOTTOM_10PT} ${COMMON_LEADING} ${COMMON_FONT}`;

export const PDF_STYLE_CONFIG = {
  documentWrapper: 'flex flex-col items-center',
  page: [
    'w-[595px] h-[842px] min-h-[842px]',
    'bg-white p-[50px]',
    'relative flex flex-col',
    TEXT_11PT,
    COMMON_LEADING,
    TEXT_GRAY_700,
    'shadow-lg',
    COMMON_FONT,
  ].join(' '),
  logoContainer: 'mb-2',
  logo: 'h-12 w-12',
  header: 'mb-1 pb-2 border-b border-gray-300',
  nameSection: 'mb-2.5',
  name: [
    'text-[18pt] font-bold text-[#05339C]',
    MARGIN_BOTTOM_10PT,
    'tracking-normal',
    COMMON_FONT,
    COMMON_LEADING,
  ].join(' '),
  contactInfo: 'mt-0.5',
  contactItem: BASE_TEXT_STYLE,
  content: 'py-1.5 px-1',
  section: 'mb-3.5',
  sectionTitle: [
    'text-[13pt] font-semibold text-[#05339C]',
    'my-3',
    COMMON_LEADING,
    COMMON_FONT,
  ].join(' '),
  text: BASE_TEXT_STYLE,
  paragraph: `${BASE_TEXT_STYLE} text-justify`,
  keyValueContainer: 'mb-1',
  timelineContainer: 'space-y-2.5',
  timelineItem: 'mb-2.5 break-inside-avoid',
  timelineTitle: [
    'font-semibold text-gray-900',
    'mt-[10pt]',
    TEXT_11PT,
    COMMON_LEADING,
    'break-after-avoid',
    COMMON_FONT,
  ].join(' '),
  timelineOrganization: ['font-bold text-[#05339C]', TEXT_11PT, COMMON_FONT, COMMON_LEADING].join(
    ' '
  ),
  timelineDate: ['font-normal text-gray-900', 'text-[10pt]', COMMON_FONT, COMMON_LEADING].join(' '),
  timelineDescription: BASE_TEXT_STYLE,
  baseText: `${TEXT_11PT} ${TEXT_GRAY_700} ${COMMON_LEADING} ${COMMON_FONT}`,
  list: 'space-y-0 mt-0.5',
  listItem: ['ps-2 ml-9 list-disc', TEXT_11PT, TEXT_GRAY_700, COMMON_LEADING, COMMON_FONT].join(
    ' '
  ),
  tagsContainer: 'flex flex-wrap gap-1 mt-1',
  tag: ['px-2 py-0.5', 'bg-gray-100', TEXT_GRAY_700, 'rounded', 'text-[10pt]', COMMON_FONT].join(
    ' '
  ),
  cardsContainer: 'space-y-2',
  card: 'p-2.5 bg-gray-50 rounded',
  cardTitle: ['font-semibold text-gray-900', 'mb-0.5', TEXT_11PT, COMMON_FONT].join(' '),
  cardMetadata: 'flex gap-2 mt-0.5 text-[10pt] text-gray-600',
  cardMetadataItem: '',
  footer: 'absolute bottom-[28px] left-[28px] right-[28px] text-center text-[7pt] text-gray-500',
};
