import PropTypes from 'prop-types';

import { ChatImage } from '../generated-image/ChatImage';

/**
 * Custom `img` renderer for markdown content in agent chat. Backend responses
 * embed image links as root-relative paths (e.g. `/api/v1/agents/.../stream`)
 * that lack the API base URL and sit behind an authenticated endpoint. The
 * shared ChatImage resolves + fetches those, renders direct URLs as-is, and
 * makes every image clickable to open the preview panel.
 */
export function MarkdownImage({ src, alt, ...rest }) {
  return <ChatImage src={src} alt={alt} {...rest} />;
}

MarkdownImage.propTypes = {
  src: PropTypes.string,
  alt: PropTypes.string,
};

export default MarkdownImage;
