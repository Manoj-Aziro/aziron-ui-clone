import PropTypes from 'prop-types';

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function trimSnippetEdge(value, start, end) {
  const firstSpace = value.search(/\s/);

  if (firstSpace >= 0 && firstSpace < 24) {
    return {
      value: value.slice(firstSpace + 1),
      start: start + firstSpace + 1,
      end,
    };
  }

  return { value, start, end };
}

function getSnippet(value, query, before, after) {
  const matchIndex = value.toLowerCase().indexOf(query.toLowerCase());

  if (matchIndex < 0) {
    return value;
  }

  let start = Math.max(0, matchIndex - before);
  let end = Math.min(value.length, matchIndex + query.length + after);
  let snippet = value.slice(start, end);

  if (start > 0) {
    const trimmed = trimSnippetEdge(snippet, start, end);
    snippet = trimmed.value;
    start = trimmed.start;
    end = trimmed.end;
  }

  if (end < value.length) {
    const lastSpace = snippet.search(/\s+\S*$/);
    if (lastSpace > query.length) {
      snippet = snippet.slice(0, lastSpace);
    }
  }

  return `${start > 0 ? '... ' : ''}${snippet.trim()}${end < value.length ? ' ...' : ''}`;
}

export function HighlightedText({
  text,
  query,
  snippet = false,
  snippetBefore = 48,
  snippetAfter = 160,
}) {
  const value = String(text ?? '');
  const normalizedQuery = String(query || '').trim();

  if (!normalizedQuery) {
    return value;
  }

  const displayValue = snippet
    ? getSnippet(value, normalizedQuery, snippetBefore, snippetAfter)
    : value;
  const pattern = new RegExp(`(${escapeRegExp(normalizedQuery)})`, 'gi');
  const parts = displayValue.split(pattern);

  return (
    <>
      {parts.map((part, index) =>
        part.toLowerCase() === normalizedQuery.toLowerCase() ? (
          <mark
            key={`${part}-${index}`}
            className="rounded bg-amber-200/75 px-0.5 text-inherit ring-1 ring-amber-300/60 dark:bg-amber-400/25 dark:ring-amber-300/30"
          >
            {part}
          </mark>
        ) : (
          <span key={`${part}-${index}`}>{part}</span>
        )
      )}
    </>
  );
}

HighlightedText.propTypes = {
  text: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  query: PropTypes.string,
  snippet: PropTypes.bool,
  snippetBefore: PropTypes.number,
  snippetAfter: PropTypes.number,
};
