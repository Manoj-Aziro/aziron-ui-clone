/**
 * Source citation utilities.
 *
 * The backend returns retrieval sources on an assistant message's metadata,
 * mirroring `metadata.generated_image`. Different backend paths may use slightly
 * different field names, so these helpers normalize the raw payload into a
 * stable shape the UI can render and de-duplicate repeated entries.
 *
 * Normalization is intentionally centralized here (not in the stream layer) so
 * both the live-stream path and the conversation-history hydration path — which
 * store the backend metadata verbatim — render identically.
 */

// Candidate container keys the backend may use for the sources array.
const SOURCE_CONTAINER_KEYS = ['sources', 'citations', 'references', 'source_documents'];

// Per-source field aliases.
const TITLE_KEYS = [
  'title',
  'file_name',
  'filename',
  'fileName',
  'name',
  'document_name',
  'documentName',
  'source_name',
  'sourceName',
  'document',
  'source',
];

const URL_KEYS = [
  'url',
  'source_url',
  'sourceUrl',
  'document_url',
  'documentUrl',
  'link',
  'href',
  'uri',
  'web_url',
  'webUrl',
  'download_url',
  'downloadUrl',
];

const PAGE_KEYS = [
  'page',
  'page_number',
  'pageNumber',
  'page_no',
  'pageNo',
  'page_label',
  'pageLabel',
];

const DATE_KEYS = [
  'date',
  'published_at',
  'publishedAt',
  'published_date',
  'publishedDate',
  'publication_date',
  'publicationDate',
  'created_at',
  'createdAt',
  'updated_at',
  'updatedAt',
];

const TYPE_KEYS = [
  'file_type',
  'fileType',
  'type',
  'mime_type',
  'mimeType',
  'content_type',
  'contentType',
  'document_type',
  'documentType',
  'extension',
  'ext',
  'format',
];

const ID_KEYS = [
  'id',
  'document_id',
  'documentId',
  'doc_id',
  'docId',
  'chunk_id',
  'chunkId',
  'source_id',
  'sourceId',
];

const SNIPPET_KEYS = [
  'snippet',
  'excerpt',
  'summary',
  'text',
  'content',
  'chunk',
  'passage',
  'description',
];

const EXT_TO_TYPE = {
  pdf: 'pdf',
  doc: 'doc',
  docx: 'doc',
  rtf: 'doc',
  odt: 'doc',
  txt: 'txt',
  md: 'txt',
  markdown: 'txt',
  log: 'txt',
  csv: 'sheet',
  tsv: 'sheet',
  xls: 'sheet',
  xlsx: 'sheet',
  ods: 'sheet',
  ppt: 'ppt',
  pptx: 'ppt',
  odp: 'ppt',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  svg: 'image',
  bmp: 'image',
  html: 'website',
  htm: 'website',
};

const MIME_TO_TYPE = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'doc',
  'application/rtf': 'doc',
  'text/plain': 'txt',
  'text/markdown': 'txt',
  'text/csv': 'sheet',
  'application/vnd.ms-excel': 'sheet',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'sheet',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'ppt',
  'text/html': 'website',
};

/** The set of file-type buckets the UI knows how to render an icon for. */
export const SOURCE_FILE_TYPES = ['pdf', 'doc', 'txt', 'sheet', 'ppt', 'image', 'website', 'file'];

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const firstString = (obj, keys) => {
  if (!isPlainObject(obj)) return null;
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return null;
};

/**
 * Find the raw sources array inside a single container object. Accepts the array
 * directly under a known key, or one level of nesting (e.g. `sources.documents`).
 * Returns `null` when nothing usable is found.
 */
export const findRawSources = (container) => {
  if (!isPlainObject(container)) return null;

  for (const key of SOURCE_CONTAINER_KEYS) {
    const value = container[key];
    if (Array.isArray(value) && value.length > 0) {
      return value;
    }
    if (isPlainObject(value)) {
      const nested = value.documents || value.items || value.results || value.data;
      if (Array.isArray(nested) && nested.length > 0) {
        return nested;
      }
    }
  }

  return null;
};

const stripQueryHash = (value) => (typeof value === 'string' ? value.split(/[?#]/)[0] : '');

const extOf = (value) => {
  const clean = stripQueryHash(value).trim();
  const match = /\.([a-z0-9]{1,8})$/i.exec(clean);
  return match ? match[1].toLowerCase() : null;
};

const hostnameOf = (url) => {
  if (typeof url !== 'string') return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    const match = /^(?:https?:)?\/\/(?:www\.)?([^/?#]+)/i.exec(url.trim());
    return match ? match[1] : null;
  }
};

const isWebUrl = (value) => typeof value === 'string' && /^(https?:)?\/\//i.test(value.trim());

const resolveUrl = (source) => {
  const raw = firstString(source, URL_KEYS) || firstString(source?.metadata, URL_KEYS);
  return raw || null;
};

const resolvePage = (source) => {
  const containers = [source, source?.metadata, source?.loc, source?.location];
  for (const container of containers) {
    if (!isPlainObject(container)) continue;
    for (const key of PAGE_KEYS) {
      const value = container[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
      }
      if (typeof value === 'string' && value.trim()) {
        const trimmed = value.trim();
        return /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed;
      }
    }
  }
  return null;
};

const resolveDate = (source) => {
  const containers = [source, source?.metadata, source?.published, source?.publication];
  for (const container of containers) {
    const value = firstString(container, DATE_KEYS);
    if (value) {
      return value;
    }
  }
  return null;
};

/**
 * Resolve a source's file-type bucket (one of SOURCE_FILE_TYPES) from an explicit
 * type/mime field, otherwise inferred from the title/url extension, otherwise
 * `website` when a URL is present, otherwise `file`.
 */
export const resolveSourceFileType = (source, title, url) => {
  const rawType = firstString(source, TYPE_KEYS) || firstString(source?.metadata, TYPE_KEYS);
  if (rawType) {
    const lower = rawType.toLowerCase();
    if (MIME_TO_TYPE[lower]) return MIME_TO_TYPE[lower];
    if (EXT_TO_TYPE[lower]) return EXT_TO_TYPE[lower];
    if (lower.includes('pdf')) return 'pdf';
    if (lower.includes('sheet') || lower.includes('excel') || lower.includes('csv')) return 'sheet';
    if (lower.includes('word') || lower.includes('doc')) return 'doc';
    if (lower.includes('presentation') || lower.includes('powerpoint') || lower.includes('ppt')) {
      return 'ppt';
    }
    if (lower.includes('image') || lower.startsWith('img')) return 'image';
    if (
      lower === 'web' ||
      lower === 'url' ||
      lower === 'link' ||
      lower.includes('website') ||
      lower.includes('html')
    ) {
      return 'website';
    }
    if (lower.includes('text') || lower === 'txt' || lower === 'plain') return 'txt';
  }

  const ext = extOf(title) || extOf(url);
  if (ext && EXT_TO_TYPE[ext]) return EXT_TO_TYPE[ext];

  if (url && isWebUrl(url)) return 'website';
  return 'file';
};

const inferSourceFromString = (value) => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return isWebUrl(trimmed) ? { url: trimmed } : { title: trimmed };
};

const buildDedupeKey = ({ url, title, page }) => {
  if (url) return `url:${url.toLowerCase()}`;
  return `doc:${(title || '').toLowerCase()}#${page ?? ''}`;
};

const normalizeSource = (rawSource) => {
  const source = typeof rawSource === 'string' ? inferSourceFromString(rawSource) : rawSource;
  if (!isPlainObject(source)) return null;

  const url = resolveUrl(source);
  let title = firstString(source, TITLE_KEYS);
  if (!title && url) {
    title = hostnameOf(url) || url;
  }
  if (!title) {
    title = 'Source';
  }

  const page = resolvePage(source);
  const date = resolveDate(source);
  const fileType = resolveSourceFileType(source, title, url);
  const id = firstString(source, ID_KEYS);
  const snippet = firstString(source, SNIPPET_KEYS);
  const domain = url ? hostnameOf(url) : null;

  return {
    id: id || null,
    title,
    fileType,
    page,
    date,
    url,
    domain,
    snippet: snippet && snippet !== title ? snippet : null,
    dedupeKey: buildDedupeKey({ url, title, page }),
  };
};

/**
 * Favicon URL for a web source, resolved via Google's favicon service so any
 * site gets a real icon regardless of where it hosts its favicon. Accepts a
 * full URL or a bare domain. The `<img>` should fall back gracefully (e.g. to a
 * globe icon) on error.
 */
export const faviconUrl = (urlOrDomain, size = 64) => {
  if (!urlOrDomain || typeof urlOrDomain !== 'string') return null;

  let domain = urlOrDomain.trim();
  try {
    domain = new URL(urlOrDomain).hostname;
  } catch {
    // Not a full URL — treat the value as a bare domain.
  }
  domain = domain.replace(/^www\./, '').replace(/\/.*$/, '');
  if (!domain) return null;

  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=${size}`;
};

const SOURCE_URL_IN_TEXT = /(https?:\/\/[^\s<>()[\]]+)/i;
const MARKDOWN_LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/i;
const LIST_ITEM_PREFIX = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/;

// A single line that introduces an inline sources block, e.g. `Sources:`,
// `**References:**`, `## Citations`, `### 📚 Sources`, or the inline form
// `Sources: https://a https://b`. The `[^\w\s*+-]+` allows a leading emoji /
// decorator (📚, 🔗, …) between the markdown markers and the label — but not
// list markers (- * +), so real list items aren't mistaken for headings. Group 1
// captures any trailing text on the same line (used for the inline form).
const SOURCES_HEADING_LINE =
  /^[ \t]*(?:#{1,6}[ \t]*)?(?:\*\*|__)?[ \t]*(?:[^\w\s*+-]+[ \t]*)?(?:sources?|references?|citations?|current[ \t]+reference[ \t]+points|reference[ \t]+points)[ \t]*:?[ \t]*(?:\*\*|__)?[ \t]*(.*)$/i;

// A line whose entire content is a single URL (optionally angle-bracketed).
const BARE_URL_LINE = /^[ \t]*<?(https?:\/\/[^\s<>]+)>?[ \t]*$/i;

// All URLs on a line (used for the inline `Sources: url url` form).
const URL_GLOBAL = /https?:\/\/[^\s<>()[\]]+/gi;

const stripTrailingUrlPunct = (url) => url.replace(/[.,;:!?)\]}>'"]+$/, '');

const cleanInlineTitle = (value) =>
  (value || '')
    .replace(/[`*_~]+/g, '')
    .replace(/^[<[({]+|[>\])}]+$/g, '')
    .replace(/[\s:–—-]+$/, '')
    .trim();

const parseSourceListItem = (text) => {
  if (!text) return null;

  const mdLink = MARKDOWN_LINK.exec(text);
  if (mdLink) {
    return { title: cleanInlineTitle(mdLink[1]) || null, url: stripTrailingUrlPunct(mdLink[2]) };
  }

  const urlMatch = SOURCE_URL_IN_TEXT.exec(text);
  if (!urlMatch) return null;

  const url = stripTrailingUrlPunct(urlMatch[1]);
  const title = cleanInlineTitle(text.slice(0, urlMatch.index));
  return { title: title || null, url };
};

// Non-source prose lines allowed between the heading and the first source (e.g.
// "Here are the references:") before we give up on the block.
const SOURCES_BLOCK_INTRO_BUDGET = 3;

/**
 * Collect one sources block starting at `headingIndex`. Handles several shapes:
 *  - single-line items: `- Title: url`, `- [Title](url)`, `1. url`
 *  - bare-URL lines
 *  - two-line items: a `- **Title:**` label line followed by the URL on the next
 *    (indented) line — common when the model bolds the label
 *  - loose lists (blank lines between items) and an intro line or two
 *  - inline URLs on the heading line itself
 * A non-list prose line (even one containing a URL, e.g. "read more at …") ends
 * the block once sources have started, so trailing prose isn't captured. Returns
 * the parsed sources and the last line index that belongs to the block.
 */
const collectSourcesBlock = (lines, headingIndex, trailing) => {
  const sources = [];

  if (trailing) {
    for (const url of trailing.match(URL_GLOBAL) || []) {
      sources.push({ title: null, url: stripTrailingUrlPunct(url) });
    }
  }

  let endIndex = headingIndex;
  let sawSource = sources.length > 0;
  let introBudget = SOURCES_BLOCK_INTRO_BUDGET;
  // Title from a `- **Label:**` line whose URL sits on a following line.
  let pendingLabel = null;

  for (let i = headingIndex + 1; i < lines.length; i += 1) {
    const line = lines[i];

    if (line.trim() === '') {
      endIndex = i; // blank lines never end a block (loose lists)
      continue;
    }

    if (LIST_ITEM_PREFIX.test(line)) {
      const itemText = line.replace(LIST_ITEM_PREFIX, '').trim();
      const parsed = parseSourceListItem(itemText);
      if (parsed && parsed.url) {
        sources.push({ title: parsed.title || pendingLabel || null, url: parsed.url });
        pendingLabel = null;
        sawSource = true;
      } else {
        // A list item with no URL is a label awaiting its URL on the next line
        // (e.g. `- **Title:**`). Remember it and keep scanning.
        pendingLabel = cleanInlineTitle(itemText) || null;
      }
      endIndex = i;
      continue;
    }

    // A non-list line that is entirely a URL — a bare URL or the indented URL
    // continuation of a `- **Label:**` line above.
    const bare = BARE_URL_LINE.exec(line);
    if (bare) {
      sources.push({ title: pendingLabel || null, url: stripTrailingUrlPunct(bare[1]) });
      pendingLabel = null;
      sawSource = true;
      endIndex = i;
      continue;
    }

    // Non-list, non-URL prose: an intro before the first source, otherwise it
    // ends the block.
    if (!sawSource && introBudget > 0) {
      introBudget -= 1;
      endIndex = i;
      continue;
    }
    break;
  }

  // Don't strip trailing blank lines that actually belong to the following prose.
  while (endIndex > headingIndex && lines[endIndex].trim() === '') {
    endIndex -= 1;
  }

  return { sources: sources.filter((item) => item.url), endIndex };
};

/**
 * Extract sources from `Sources:` / `References:` blocks — a label on its own
 * line followed by a list, bare-URL lines, or URLs inline on the heading line
 * (the shape the dashboard search endpoint returns). Returns the parsed sources
 * plus the content with each block removed so it isn't rendered twice.
 */
const extractSourceBlocks = (content) => {
  const lines = content.split('\n');
  const removed = new Array(lines.length).fill(false);
  const sources = [];

  for (let i = 0; i < lines.length; i += 1) {
    const headingMatch = SOURCES_HEADING_LINE.exec(lines[i]);
    if (!headingMatch) continue;

    // A clean heading has nothing after the label, or begins the citation list
    // inline with a URL. Other trailing prose (e.g. "Sources of income")
    // means this line isn't a citations heading.
    const trailing = (headingMatch[1] || '').trim();
    if (trailing && !/^https?:\/\//i.test(trailing)) continue;

    const block = collectSourcesBlock(lines, i, trailing);
    if (block.sources.length === 0) continue;

    sources.push(...block.sources);
    for (let j = i; j <= block.endIndex; j += 1) {
      removed[j] = true;
    }
    i = block.endIndex;
  }

  if (sources.length === 0) {
    return { sources: [], content };
  }

  const stripped = lines
    .filter((_, idx) => !removed[idx])
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { sources, content: stripped };
};

// A `Sources:` / `References:` / `Citations:` label at a sentence boundary
// (start, newline, or after `.`/`!`/`?`) followed by a run of markdown links /
// URLs on the same line — e.g. `…on those points. Sources: [Indeed](https://…),
// [LinkedIn](https://…).` This is the shape returned in conversation history.
const INLINE_CITATION_LABEL =
  /(^|\n|[.!?)]\s+)(?:\*\*|__)?[ \t]*(?:sources?|references?|citations?|current[ \t]+reference[ \t]+points|reference[ \t]+points)[ \t]*(?:\*\*|__)?[ \t]*:[ \t]*(?:\*\*|__)?[ \t]*/gi;

// A single citation token at the start of the remaining run: a markdown link
// (groups 1=title, 2=url) or a bare/angle-bracketed URL (group 3).
const CITATION_TOKEN = /^(?:\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|<?(https?:\/\/[^\s<>,;]+)>?)/i;

// Separator between citation tokens: comma/semicolon/&/and/or with whitespace,
// or whitespace alone. Must consume at least one character.
const CITATION_SEPARATOR = /^(?:[ \t]*(?:,|;|&|\band\b|\bor\b)[ \t]*|[ \t]+)/i;

/**
 * Extract inline citation runs that appear mid-paragraph (label + a comma/space
 * separated run of markdown links or URLs on the same line). Returns the parsed
 * sources plus the content with each run removed. Prose before/after the run is
 * preserved; a mid-sentence "sources:" with no links following is left untouched.
 */
const extractInlineCitations = (content) => {
  const sources = [];
  const removals = [];

  INLINE_CITATION_LABEL.lastIndex = 0;
  let match;
  while ((match = INLINE_CITATION_LABEL.exec(content)) !== null) {
    const labelStart = match.index + match[1].length;
    let pos = INLINE_CITATION_LABEL.lastIndex;
    const runSources = [];
    let runEnd = pos;

    while (pos < content.length) {
      const token = CITATION_TOKEN.exec(content.slice(pos));
      if (!token) break;

      if (token[2]) {
        runSources.push({
          title: cleanInlineTitle(token[1]) || null,
          url: stripTrailingUrlPunct(token[2]),
        });
      } else if (token[3]) {
        runSources.push({ title: null, url: stripTrailingUrlPunct(token[3]) });
      }

      pos += token[0].length;
      runEnd = pos;

      const sep = CITATION_SEPARATOR.exec(content.slice(pos));
      if (!sep || sep[0].length === 0) break;
      pos += sep[0].length;
    }

    if (runSources.length === 0) continue;

    sources.push(...runSources);
    let end = runEnd;
    if (content[end] === '.') end += 1; // swallow the sentence-ending period
    // Consume trailing spaces/tabs (but not newlines) so removing a mid-sentence
    // run doesn't leave a double space between the surrounding words.
    while (end < content.length && (content[end] === ' ' || content[end] === '\t')) {
      end += 1;
    }
    removals.push([labelStart, end]);
    INLINE_CITATION_LABEL.lastIndex = end;
  }

  if (sources.length === 0) {
    return { sources: [], content };
  }

  let stripped = '';
  let cursor = 0;
  for (const [start, end] of removals) {
    stripped += content.slice(cursor, start);
    cursor = end;
  }
  stripped += content.slice(cursor);
  stripped = stripped
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { sources, content: stripped };
};

const buildLineStartOffsets = (lines) => {
  const offsets = [];
  let offset = 0;

  for (const line of lines) {
    offsets.push(offset);
    offset += line.length + 1;
  }

  return offsets;
};

const getLineEndOffset = (content, lineStarts, lines, index) => {
  let end = lineStarts[index] + lines[index].length;
  if (end < content.length && content[end] === '\n') {
    end += 1;
  }
  return end;
};

const rangesOverlap = (start, end, ranges) =>
  ranges.some((range) => start < range.end && end > range.start);

const collectSourceBlockRanges = (content) => {
  const lines = content.split('\n');
  const lineStarts = buildLineStartOffsets(lines);
  const ranges = [];

  for (let i = 0; i < lines.length; i += 1) {
    const headingMatch = SOURCES_HEADING_LINE.exec(lines[i]);
    if (!headingMatch) continue;

    const trailing = (headingMatch[1] || '').trim();
    if (trailing && !/^https?:\/\//i.test(trailing)) continue;

    const block = collectSourcesBlock(lines, i, trailing);
    if (block.sources.length === 0) continue;

    ranges.push({
      start: lineStarts[i],
      end: getLineEndOffset(content, lineStarts, lines, block.endIndex),
      sources: block.sources,
    });
    i = block.endIndex;
  }

  return ranges;
};

const collectInlineCitationRanges = (content, blockedRanges) => {
  const ranges = [];

  INLINE_CITATION_LABEL.lastIndex = 0;
  let match;
  while ((match = INLINE_CITATION_LABEL.exec(content)) !== null) {
    const labelStart = match.index + match[1].length;
    let pos = INLINE_CITATION_LABEL.lastIndex;
    const runSources = [];
    let runEnd = pos;

    while (pos < content.length) {
      const token = CITATION_TOKEN.exec(content.slice(pos));
      if (!token) break;

      if (token[2]) {
        runSources.push({
          title: cleanInlineTitle(token[1]) || null,
          url: stripTrailingUrlPunct(token[2]),
        });
      } else if (token[3]) {
        runSources.push({ title: null, url: stripTrailingUrlPunct(token[3]) });
      }

      pos += token[0].length;
      runEnd = pos;

      const sep = CITATION_SEPARATOR.exec(content.slice(pos));
      if (!sep || sep[0].length === 0) break;
      pos += sep[0].length;
    }

    if (runSources.length === 0) continue;

    let end = runEnd;
    if (content[end] === '.') end += 1;
    while (end < content.length && (content[end] === ' ' || content[end] === '\t')) {
      end += 1;
    }

    if (!rangesOverlap(labelStart, end, blockedRanges)) {
      ranges.push({ start: labelStart, end, sources: runSources });
    }
    INLINE_CITATION_LABEL.lastIndex = end;
  }

  return ranges;
};

const collectCitationRanges = (content) => {
  const blockRanges = collectSourceBlockRanges(content);
  const inlineRanges = collectInlineCitationRanges(content, blockRanges);
  const ranges = [...blockRanges, ...inlineRanges].sort((a, b) => a.start - b.start);
  const result = [];

  for (const range of ranges) {
    if (result.length > 0 && range.start < result[result.length - 1].end) {
      continue;
    }
    result.push(range);
  }

  return result;
};

const cleanExtractedContent = (value) =>
  value
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const stripCitationRanges = (content, ranges) => {
  let stripped = '';
  let cursor = 0;

  for (const range of ranges) {
    stripped += content.slice(cursor, range.start);
    cursor = range.end;
  }
  stripped += content.slice(cursor);

  return cleanExtractedContent(stripped);
};

const buildSourceSections = (content, ranges) => {
  if (ranges.length === 0) {
    return [{ content, sources: [] }];
  }

  const sections = [];
  let pendingContent = '';
  let cursor = 0;

  for (const range of ranges) {
    pendingContent += content.slice(cursor, range.start);
    const sectionContent = cleanExtractedContent(pendingContent);

    if (sectionContent) {
      sections.push({ content: sectionContent, sources: [...range.sources] });
    } else if (sections.length > 0) {
      sections[sections.length - 1].sources.push(...range.sources);
    } else {
      sections.push({ content: '', sources: [...range.sources] });
    }

    pendingContent = '';
    cursor = range.end;
  }

  pendingContent += content.slice(cursor);
  const tailContent = cleanExtractedContent(pendingContent);
  if (tailContent || sections.length === 0) {
    sections.push({ content: tailContent, sources: [] });
  }

  return sections.filter((section) => section.content || section.sources.length > 0);
};

/**
 * Extract web source citations the model emitted inline in the markdown body and
 * return the parsed sources plus the content with those citations removed (so they
 * aren't rendered twice). Handles both shapes seen from the backend:
 *   1. a `Sources:` block — label on its own line + a list / bare URLs (search), and
 *   2. an inline run — `…text. Sources: [A](url), [B](url).` mid-paragraph (history).
 * When no citations are found, the content is returned unchanged and `sources` is empty.
 */
export const extractInlineSources = (content) => {
  if (typeof content !== 'string' || !content) {
    return { sources: [], content: typeof content === 'string' ? content : '' };
  }

  const inline = extractInlineCitations(content);
  const block = extractSourceBlocks(inline.content);

  return {
    sources: [...inline.sources, ...block.sources],
    content: block.content,
  };
};

/**
 * Section-aware variant of `extractInlineSources`. In addition to the stripped
 * full content, it keeps each citation run attached to the prose that immediately
 * precedes it, so the UI can render source pills where the model placed them.
 */
export const extractInlineSourceSections = (content) => {
  if (typeof content !== 'string' || !content) {
    return {
      sources: [],
      content: typeof content === 'string' ? content : '',
      sections: [],
    };
  }

  const ranges = collectCitationRanges(content);
  if (ranges.length === 0) {
    return {
      sources: [],
      content,
      sections: [{ content, sources: [] }],
    };
  }

  const sections = buildSourceSections(content, ranges);
  return {
    sources: sections.flatMap((section) => section.sources),
    content: stripCitationRanges(content, ranges),
    sections,
  };
};

/**
 * Normalize a raw sources array into a stable, de-duplicated list of display
 * sources. Duplicate entries (same URL, or same document + page) collapse to a
 * single card; first occurrence wins, order preserved.
 */
export const normalizeSources = (rawList) => {
  if (!Array.isArray(rawList)) return [];

  const seen = new Set();
  const result = [];

  for (const rawSource of rawList) {
    const normalized = normalizeSource(rawSource);
    if (!normalized) continue;
    if (seen.has(normalized.dedupeKey)) continue;
    seen.add(normalized.dedupeKey);
    result.push(normalized);
  }

  return result;
};

/**
 * Extract and normalize the source citations attached to an assistant message.
 * Returns an empty array when the message carries no sources.
 */
export const getMessageSources = (message) => {
  const metadata = message?.metadata;
  // Unified chat surfaces (agents, knowledge base, flows, marketplace) store
  // sources at `metadata.sources`. The dashboard wraps the raw backend metadata
  // under `metadata.streamMetadata`, so check there too — this keeps citations
  // rendering identically on every surface without special-casing callers.
  const rawList = findRawSources(metadata) || findRawSources(metadata?.streamMetadata);
  return normalizeSources(rawList);
};
