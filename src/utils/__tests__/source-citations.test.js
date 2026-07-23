import { describe, expect, it } from 'vitest';

import {
  extractInlineSourceSections,
  extractInlineSources,
  faviconUrl,
  findRawSources,
  getMessageSources,
  normalizeSources,
  resolveSourceFileType,
} from '../source-citations';

describe('findRawSources', () => {
  it('returns null for non-objects and empty containers', () => {
    expect(findRawSources(null)).toBeNull();
    expect(findRawSources(undefined)).toBeNull();
    expect(findRawSources('nope')).toBeNull();
    expect(findRawSources({})).toBeNull();
    expect(findRawSources({ sources: [] })).toBeNull();
  });

  it('finds the array under any supported container key', () => {
    expect(findRawSources({ sources: [{ title: 'a' }] })).toHaveLength(1);
    expect(findRawSources({ citations: [{ title: 'a' }] })).toHaveLength(1);
    expect(findRawSources({ references: [{ title: 'a' }] })).toHaveLength(1);
    expect(findRawSources({ source_documents: [{ title: 'a' }] })).toHaveLength(1);
  });

  it('digs one level into a nested container object', () => {
    expect(findRawSources({ sources: { documents: [{ title: 'a' }] } })).toHaveLength(1);
    expect(
      findRawSources({ citations: { results: [{ title: 'a' }, { title: 'b' }] } })
    ).toHaveLength(2);
  });
});

describe('resolveSourceFileType', () => {
  it('resolves from an explicit mime type', () => {
    expect(resolveSourceFileType({ mime_type: 'application/pdf' })).toBe('pdf');
    expect(resolveSourceFileType({ type: 'text/html' })).toBe('website');
  });

  it('resolves from a bare type/extension word', () => {
    expect(resolveSourceFileType({ file_type: 'DOCX' })).toBe('doc');
    expect(resolveSourceFileType({ file_type: 'website' })).toBe('website');
    expect(resolveSourceFileType({ type: 'PDF' })).toBe('pdf');
  });

  it('infers from a filename or url extension', () => {
    expect(resolveSourceFileType({}, 'report.pdf')).toBe('pdf');
    expect(resolveSourceFileType({}, 'data.csv')).toBe('sheet');
    expect(resolveSourceFileType({}, 'slides.pptx')).toBe('ppt');
    expect(resolveSourceFileType({}, null, 'https://x.com/file.docx?token=1')).toBe('doc');
  });

  it('falls back to website for a web url and file otherwise', () => {
    expect(resolveSourceFileType({}, 'Untitled', 'https://example.com/page')).toBe('website');
    expect(resolveSourceFileType({}, 'Untitled', null)).toBe('file');
  });
});

describe('normalizeSources', () => {
  it('returns an empty array for non-arrays', () => {
    expect(normalizeSources(null)).toEqual([]);
    expect(normalizeSources(undefined)).toEqual([]);
    expect(normalizeSources({})).toEqual([]);
  });

  it('normalizes title, file type, page, date, url and snippet from common aliases', () => {
    const [source] = normalizeSources([
      {
        document_id: 'doc-1',
        file_name: 'Q3 Report.pdf',
        page_number: '4',
        published_date: '2026-06-08',
        source_url: 'https://files.example.com/q3.pdf',
        excerpt: 'Revenue grew 12%.',
      },
    ]);

    expect(source).toMatchObject({
      id: 'doc-1',
      title: 'Q3 Report.pdf',
      fileType: 'pdf',
      page: 4,
      date: '2026-06-08',
      url: 'https://files.example.com/q3.pdf',
      snippet: 'Revenue grew 12%.',
    });
  });

  it('derives a title from the hostname when only a url is present', () => {
    const [source] = normalizeSources([{ url: 'https://docs.example.com/guide' }]);
    expect(source.title).toBe('docs.example.com');
    expect(source.fileType).toBe('website');
  });

  it('keeps a non-numeric page label as-is', () => {
    const [source] = normalizeSources([{ title: 'Book', page: 'iv' }]);
    expect(source.page).toBe('iv');
  });

  it('accepts plain-string sources', () => {
    const result = normalizeSources(['https://a.com', 'notes.txt']);
    expect(result[0]).toMatchObject({ title: 'a.com', fileType: 'website', url: 'https://a.com' });
    expect(result[1]).toMatchObject({ title: 'notes.txt', fileType: 'txt', url: null });
  });

  it('drops empty entries', () => {
    expect(normalizeSources([null, undefined, '', {}, 'ok.txt'])).toHaveLength(2);
  });

  it('de-duplicates entries sharing the same url', () => {
    const result = normalizeSources([
      { title: 'A', url: 'https://x.com/doc' },
      { title: 'A copy', url: 'https://x.com/doc' },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe('A');
  });

  it('de-duplicates entries sharing the same document and page but keeps distinct pages', () => {
    const result = normalizeSources([
      { title: 'Manual.pdf', page: 2 },
      { title: 'Manual.pdf', page: 2 },
      { title: 'Manual.pdf', page: 3 },
    ]);
    expect(result).toHaveLength(2);
    expect(result.map((s) => s.page)).toEqual([2, 3]);
  });
});

describe('getMessageSources', () => {
  it('returns an empty array when the message has no sources', () => {
    expect(getMessageSources(undefined)).toEqual([]);
    expect(getMessageSources({})).toEqual([]);
    expect(getMessageSources({ metadata: {} })).toEqual([]);
    expect(getMessageSources({ metadata: { generated_image: {} } })).toEqual([]);
  });

  it('extracts and normalizes sources from message metadata', () => {
    const sources = getMessageSources({
      metadata: {
        sources: [
          { title: 'Doc.pdf', page: 1 },
          { title: 'Doc.pdf', page: 1 },
        ],
      },
    });
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({ title: 'Doc.pdf', fileType: 'pdf', page: 1 });
  });

  it('extracts sources nested under metadata.streamMetadata (dashboard path)', () => {
    const sources = getMessageSources({
      metadata: {
        provider: 'anthropic',
        model: 'claude',
        streamMetadata: { sources: [{ file_name: 'Guide.docx', page: 7 }] },
      },
    });
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({ title: 'Guide.docx', fileType: 'doc', page: 7 });
  });
});

describe('normalizeSources domain', () => {
  it('exposes the domain for web sources', () => {
    const [source] = normalizeSources([{ url: 'https://www.worldometers.info/world-population/' }]);
    expect(source.domain).toBe('worldometers.info');
    expect(source.fileType).toBe('website');
  });
});

describe('faviconUrl', () => {
  it('builds a Google favicon-service url from a full url (host extracted, www dropped)', () => {
    expect(faviconUrl('https://www.apnews.com/article/x?y=1')).toBe(
      'https://www.google.com/s2/favicons?domain=apnews.com&sz=64'
    );
  });

  it('builds one from a bare domain and honours the size', () => {
    expect(faviconUrl('apnews.com')).toBe(
      'https://www.google.com/s2/favicons?domain=apnews.com&sz=64'
    );
    expect(faviconUrl('apnews.com', 128)).toContain('sz=128');
  });

  it('returns null for empty or non-string input', () => {
    expect(faviconUrl(null)).toBeNull();
    expect(faviconUrl('')).toBeNull();
    expect(faviconUrl(42)).toBeNull();
  });
});

describe('extractInlineSources', () => {
  // Mirrors the real dashboard search response shape: a trailing `Sources:` list
  // of `title: url` items, followed by a closing sentence.
  const SEARCH_CONTENT = [
    "Russia's population is about **143.4 million**.",
    '',
    'Sources:',
    '- UN-based series via Worldometer: https://www.worldometers.info/world-population/russia-population/',
    '- World Bank population data for Russia: https://data.worldbank.org/indicator/SP.POP.TOTL?locations=RU',
    '- AP on demographic decline: https://apnews.com/article/russia-birth-rate-63ab4675ff6d4e415630b7c830799077',
    '',
    'If you want, I can also give you a **year-by-year table**.',
  ].join('\n');

  it('returns content unchanged and no sources when there is no sources block', () => {
    const result = extractInlineSources('Just a plain answer with no citations.');
    expect(result.sources).toEqual([]);
    expect(result.content).toBe('Just a plain answer with no citations.');
  });

  it('handles non-string input', () => {
    expect(extractInlineSources(undefined)).toEqual({ sources: [], content: '' });
    expect(extractInlineSources(null)).toEqual({ sources: [], content: '' });
  });

  it('parses a trailing Sources list and strips it while keeping surrounding prose', () => {
    const { sources, content } = extractInlineSources(SEARCH_CONTENT);

    expect(sources).toHaveLength(3);
    expect(sources[0]).toEqual({
      title: 'UN-based series via Worldometer',
      url: 'https://www.worldometers.info/world-population/russia-population/',
    });
    expect(sources[1].url).toContain('data.worldbank.org');

    expect(content).toContain('143.4 million');
    expect(content).toContain('year-by-year table');
    expect(content).not.toContain('Sources:');
    expect(content).not.toContain('worldometers.info');
  });

  it('feeds normalizeSources to produce Perplexity-ready web cards', () => {
    const { sources } = extractInlineSources(SEARCH_CONTENT);
    const normalized = normalizeSources(sources);
    expect(normalized.map((s) => s.domain)).toEqual([
      'worldometers.info',
      'data.worldbank.org',
      'apnews.com',
    ]);
    expect(normalized.every((s) => s.fileType === 'website')).toBe(true);
  });

  it('supports markdown-link and bold-heading formats', () => {
    const content = [
      'Answer.',
      '',
      '**References:**',
      '- [Worldometer](https://www.worldometers.info/x)',
      '1. [World Bank](https://data.worldbank.org/y)',
    ].join('\n');
    const { sources, content: body } = extractInlineSources(content);
    expect(sources).toEqual([
      { title: 'Worldometer', url: 'https://www.worldometers.info/x' },
      { title: 'World Bank', url: 'https://data.worldbank.org/y' },
    ]);
    expect(body).toBe('Answer.');
  });

  it('does not strip a Sources heading whose list has no urls', () => {
    const content = 'Answer.\n\nSources:\n- internal knowledge\n- prior conversation';
    const result = extractInlineSources(content);
    expect(result.sources).toEqual([]);
    expect(result.content).toBe(content);
  });

  // Regression: sources blocks that are NOT a clean end-of-content list.
  it('parses a sources block in the middle and keeps prose on both sides', () => {
    const { sources, content } = extractInlineSources(
      'Intro paragraph.\n\nSources:\n- A: https://a.com\n- B: https://b.com\n\nA follow-up paragraph that continues the answer.'
    );
    expect(sources.map((s) => s.url)).toEqual(['https://a.com', 'https://b.com']);
    expect(content).toBe('Intro paragraph.\n\nA follow-up paragraph that continues the answer.');
  });

  it('tolerates an intro line between the heading and the list', () => {
    const { sources, content } = extractInlineSources(
      'Answer.\n\nSources:\nHere are the references I used:\n- A: https://a.com\n- B: https://b.com\n\nMore.'
    );
    expect(sources).toHaveLength(2);
    expect(content).toBe('Answer.\n\nMore.');
  });

  it('handles a loose list with blank lines between items', () => {
    const { sources, content } = extractInlineSources(
      'Answer.\n\nSources:\n\n- A: https://a.com\n\n- B: https://b.com\n\nMore.'
    );
    expect(sources.map((s) => s.url)).toEqual(['https://a.com', 'https://b.com']);
    expect(content).toBe('Answer.\n\nMore.');
  });

  it('handles the inline form with URLs on the heading line', () => {
    const { sources, content } = extractInlineSources(
      'Answer.\n\nSources: https://a.com and https://b.com\n\nMore.'
    );
    expect(sources.map((s) => s.url)).toEqual(['https://a.com', 'https://b.com']);
    expect(content).toBe('Answer.\n\nMore.');
  });

  it('handles bare URL lines under the heading', () => {
    const { sources, content } = extractInlineSources(
      'Answer.\n\nSources:\nhttps://a.com\nhttps://b.com\n\nMore.'
    );
    expect(sources.map((s) => s.url)).toEqual(['https://a.com', 'https://b.com']);
    expect(content).toBe('Answer.\n\nMore.');
  });

  it('parses multiple sources blocks in one answer', () => {
    const { sources, content } = extractInlineSources(
      'Part one.\n\nSources:\n- A: https://a.com\n\nPart two.\n\nSources:\n- B: https://b.com\n\nEnd.'
    );
    expect(sources.map((s) => s.url)).toEqual(['https://a.com', 'https://b.com']);
    expect(content).toBe('Part one.\n\nPart two.\n\nEnd.');
  });

  it('does not capture a trailing sentence that merely contains a url', () => {
    const { sources, content } = extractInlineSources(
      'Answer.\n\nSources:\n- A: https://a.com\nRead more at https://more.com for details.'
    );
    expect(sources.map((s) => s.url)).toEqual(['https://a.com']);
    expect(content).toContain('Read more at https://more.com for details.');
  });

  it('does not treat a mid-sentence "sources" word as a heading', () => {
    const content = 'According to several sources: the numbers vary a lot across methods.';
    const result = extractInlineSources(content);
    expect(result.sources).toEqual([]);
    expect(result.content).toBe(content);
  });
});

describe('extractInlineSources — inline mid-paragraph run (conversation history)', () => {
  // The exact shape returned in temps/conversationApiResponse.json: a `Sources:`
  // label mid-paragraph followed by comma-separated markdown links, then prose.
  const HISTORY_CONTENT =
    'Recent guidance from Indeed, LinkedIn, and Jobscan is consistent on those points. ' +
    'Sources: [Indeed ATS resume guide](https://www.indeed.com/career-advice/resumes-cover-letters/ats-resume-template), ' +
    '[Indeed ATS formatting tips](https://www.indeed.com/career-advice/resumes-cover-letters/automated-screening-resume), ' +
    '[LinkedIn ATS formatting tips](https://www.linkedin.com/top-content/career/resume-tips/ats-friendly-resume-formatting-tips/), ' +
    '[Jobscan ATS guidance](https://www.jobscan.co/).\n\n' +
    'A competitive modern resume should usually include:\n- A clear headline aligned to the role.';

  it('parses inline comma-separated markdown links after a mid-paragraph label', () => {
    const { sources } = extractInlineSources(HISTORY_CONTENT);

    expect(sources).toHaveLength(4);
    expect(sources.map((s) => s.title)).toEqual([
      'Indeed ATS resume guide',
      'Indeed ATS formatting tips',
      'LinkedIn ATS formatting tips',
      'Jobscan ATS guidance',
    ]);
    expect(sources.map((s) => s.url)).toEqual([
      'https://www.indeed.com/career-advice/resumes-cover-letters/ats-resume-template',
      'https://www.indeed.com/career-advice/resumes-cover-letters/automated-screening-resume',
      'https://www.linkedin.com/top-content/career/resume-tips/ats-friendly-resume-formatting-tips/',
      'https://www.jobscan.co/',
    ]);
  });

  it('strips the citation run but keeps the prose on both sides', () => {
    const { content } = extractInlineSources(HISTORY_CONTENT);
    expect(content).toContain('is consistent on those points.');
    expect(content).toContain('A competitive modern resume should usually include:');
    expect(content).toContain('- A clear headline aligned to the role.');
    expect(content).not.toContain('Sources:');
    expect(content).not.toMatch(/https?:\/\//);
  });

  it('normalizes inline sources into web pills (favicon domains)', () => {
    const { sources } = extractInlineSources(HISTORY_CONTENT);
    const normalized = normalizeSources(sources);
    expect(normalized.map((s) => s.domain)).toEqual([
      'indeed.com',
      'indeed.com',
      'linkedin.com',
      'jobscan.co',
    ]);
    expect(normalized.every((s) => s.fileType === 'website')).toBe(true);
  });

  it('supports bare URLs and the References/Citations labels inline', () => {
    const { sources, content } = extractInlineSources(
      'See the data. References: https://a.com and https://b.com. Thanks.'
    );
    expect(sources.map((s) => s.url)).toEqual(['https://a.com', 'https://b.com']);
    expect(content).toBe('See the data. Thanks.');
  });

  it('handles both a block and an inline run in the same answer', () => {
    const { sources, content } = extractInlineSources(
      'Intro. Sources: [A](https://a.com).\n\nMore.\n\nReferences:\n- B: https://b.com'
    );
    expect(sources.map((s) => s.url).sort()).toEqual(['https://a.com', 'https://b.com']);
    expect(content).toContain('Intro.');
    expect(content).toContain('More.');
    expect(content).not.toMatch(/https?:\/\//);
  });

  it('leaves a mid-sentence "sources:" with no links untouched', () => {
    const content = 'This draws on several sources: internal notes and prior chats.';
    const result = extractInlineSources(content);
    expect(result.sources).toEqual([]);
    expect(result.content).toBe(content);
  });
});

describe('extractInlineSources — real backend sample formats', () => {
  it('detects an emoji-decorated markdown heading (### 📚 Sources)', () => {
    const { sources, content } = extractInlineSources(
      'Answer.\n\n### 📚 Sources\n\n- Worldometer: https://www.worldometers.info/x\n\nMore.'
    );
    expect(sources).toHaveLength(1);
    expect(sources[0].url).toBe('https://www.worldometers.info/x');
    expect(content).toBe('Answer.\n\nMore.');
  });

  it('parses two-line items: "- **Label:**" then the URL on the next line (search2)', () => {
    const content = [
      '### 📚 Sources',
      '',
      '- **India Meteorological Department (IMD) — Official Forecasts:**',
      '  https://mausam.imd.gov.in',
      '',
      '- **Skymet Weather India:**',
      '  https://www.skymetweather.com/',
      '',
      '> **Note:** verify with the IMD official website.',
    ].join('\n');
    const { sources, content: body } = extractInlineSources(content);
    const norm = normalizeSources(sources);
    expect(norm).toHaveLength(2);
    expect(norm[0]).toMatchObject({
      title: 'India Meteorological Department (IMD) — Official Forecasts',
      domain: 'mausam.imd.gov.in',
    });
    expect(norm[1].domain).toBe('skymetweather.com');
    expect(body).toContain('Note:');
    expect(body).not.toMatch(/https?:\/\//);
  });

  it('parses a plain "### Sources" heading with markdown-link items (search4)', () => {
    const content = [
      'Round of 16 done.',
      '',
      '### Sources',
      '- [Yahoo Sports – 2026 World Cup Results](https://sports.yahoo.com/soccer/article/x)',
      '- [ESPN – 2026 FIFA World Cup Fixtures](https://www.espn.com/soccer/story/_/id/1)',
      '- [Sofascore – FIFA World Cup 2026](https://www.sofascore.com/football/tournament/16)',
    ].join('\n');
    const { sources, content: body } = extractInlineSources(content);
    const norm = normalizeSources(sources);
    expect(norm.map((s) => s.domain)).toEqual(['sports.yahoo.com', 'espn.com', 'sofascore.com']);
    expect(norm[0].title).toContain('Yahoo Sports');
    expect(body).toBe('Round of 16 done.');
  });

  it('parses a "Current reference points" heading with source items (search3)', () => {
    const content = [
      'The practical standard is an ATS-friendly resume.',
      '',
      'Current reference points:',
      '- Indeed ATS resume guide: https://www.indeed.com/career-advice/resumes-cover-letters/ats-resume-template',
      '- LinkedIn ATS layout tips: https://www.linkedin.com/top-content/career/resume-tips/tips-for-optimizing-cv-layout-for-ats/',
      '',
      'I can also turn this into a checklist.',
    ].join('\n');
    const { sources, content: body } = extractInlineSources(content);
    const norm = normalizeSources(sources);
    expect(norm.map((s) => s.title)).toEqual([
      'Indeed ATS resume guide',
      'LinkedIn ATS layout tips',
    ]);
    expect(norm.map((s) => s.domain)).toEqual(['indeed.com', 'linkedin.com']);
    expect(body).toBe(
      'The practical standard is an ATS-friendly resume.\n\nI can also turn this into a checklist.'
    );
  });

  it('collects interleaved singular "Source:" citations between sections (so6)', () => {
    const content = [
      '`Indeed` Indeed emphasizes an ATS-friendly resume.',
      'Source: https://www.indeed.com/career-advice/resumes-cover-letters/ats-resume-template',
      'Source: https://www.indeed.com/career-advice/resumes-cover-letters/automated-screening-resume',
      '',
      "`LinkedIn` LinkedIn's guidance focuses on clean formatting.",
      'Source: https://www.linkedin.com/top-content/career/resume-tips/ats-friendly-resume-formatting-tips/',
      '',
      '`Jobscan` Jobscan is heavily ATS-focused.',
    ].join('\n');
    const { sources, content: body } = extractInlineSources(content);
    const norm = normalizeSources(sources);
    expect(norm.map((s) => s.domain)).toEqual(['indeed.com', 'indeed.com', 'linkedin.com']);
    expect(body).toContain('`Indeed` Indeed emphasizes');
    expect(body).toContain('`Jobscan` Jobscan is heavily ATS-focused');
    expect(body).not.toMatch(/https?:\/\//);
    expect(body).not.toMatch(/(^|\n)\s*Source\b/i);
  });

  it('parses single-line block items whose title contains a comma (conversation history)', () => {
    const content = [
      'Most employers want an ATS-friendly resume.',
      '',
      'Sources:',
      '- Indeed, resume writing tips: https://www.indeed.com/career-advice/resumes-cover-letters/10-resume-writing-tips',
      '- Harvard FAS career services, strong resume guide: https://careerservices.fas.harvard.edu/resources/create-a-strong-resume/',
    ].join('\n');
    const { sources, content: body } = extractInlineSources(content);
    const norm = normalizeSources(sources);
    expect(norm.map((s) => s.title)).toEqual([
      'Indeed, resume writing tips',
      'Harvard FAS career services, strong resume guide',
    ]);
    expect(body).toBe('Most employers want an ATS-friendly resume.');
  });
});

describe('extractInlineSourceSections', () => {
  it('keeps end-of-response sources attached to the final section', () => {
    const { sources, content, sections } = extractInlineSourceSections(
      'Answer with support.\n\nSources:\n- A: https://a.com\n- B: https://b.com'
    );

    expect(sources.map((source) => source.url)).toEqual(['https://a.com', 'https://b.com']);
    expect(content).toBe('Answer with support.');
    expect(sections).toEqual([
      {
        content: 'Answer with support.',
        sources: [
          { title: 'A', url: 'https://a.com' },
          { title: 'B', url: 'https://b.com' },
        ],
      },
    ]);
  });

  it('attaches sources to the section immediately before each source block', () => {
    const { content, sections } = extractInlineSourceSections(
      [
        'Eligibility depends on income and household size.',
        '',
        'Sources:',
        '- IRS guide: https://irs.gov/credits',
        '',
        'Application timing depends on your state portal.',
        '',
        'References:',
        '- State portal: https://state.example/apply',
        '',
        'I can also turn this into a checklist.',
      ].join('\n')
    );

    expect(content).toBe(
      [
        'Eligibility depends on income and household size.',
        '',
        'Application timing depends on your state portal.',
        '',
        'I can also turn this into a checklist.',
      ].join('\n')
    );
    expect(sections).toEqual([
      {
        content: 'Eligibility depends on income and household size.',
        sources: [{ title: 'IRS guide', url: 'https://irs.gov/credits' }],
      },
      {
        content: 'Application timing depends on your state portal.',
        sources: [{ title: 'State portal', url: 'https://state.example/apply' }],
      },
      {
        content: 'I can also turn this into a checklist.',
        sources: [],
      },
    ]);
  });

  it('places inline mid-paragraph citations between the surrounding prose sections', () => {
    const { content, sections } = extractInlineSourceSections(
      'First conclusion. Sources: [A](https://a.com), [B](https://b.com). Second conclusion.'
    );

    expect(content).toBe('First conclusion. Second conclusion.');
    expect(sections).toEqual([
      {
        content: 'First conclusion.',
        sources: [
          { title: 'A', url: 'https://a.com' },
          { title: 'B', url: 'https://b.com' },
        ],
      },
      {
        content: 'Second conclusion.',
        sources: [],
      },
    ]);
  });

  it('merges consecutive singular Source lines into one section pill', () => {
    const { sections } = extractInlineSourceSections(
      [
        '`Indeed` emphasizes ATS-friendly formatting.',
        'Source: https://www.indeed.com/a',
        'Source: https://www.indeed.com/b',
        '',
        '`LinkedIn` focuses on clean structure.',
        'Source: https://www.linkedin.com/c',
      ].join('\n')
    );

    expect(sections).toEqual([
      {
        content: '`Indeed` emphasizes ATS-friendly formatting.',
        sources: [
          { title: null, url: 'https://www.indeed.com/a' },
          { title: null, url: 'https://www.indeed.com/b' },
        ],
      },
      {
        content: '`LinkedIn` focuses on clean structure.',
        sources: [{ title: null, url: 'https://www.linkedin.com/c' }],
      },
    ]);
  });
});
