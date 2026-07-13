import MarkdownImage from './MarkdownImage';
import StructuredFenceRenderer from './StructuredFenceRenderer';
import rehypeStructuredFenceRenderer from './utils/rehypeStructuredFenceRenderer';

export const STREAMDOWN_COMPONENTS = {
  'fence-renderer': StructuredFenceRenderer,
  img: MarkdownImage,
};

export const STREAMDOWN_REHYPE_PLUGINS = [rehypeStructuredFenceRenderer];
