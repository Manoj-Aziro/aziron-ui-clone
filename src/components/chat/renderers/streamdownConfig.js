import StructuredFenceRenderer from './StructuredFenceRenderer';
import rehypeStructuredFenceRenderer from './utils/rehypeStructuredFenceRenderer';

export const STREAMDOWN_COMPONENTS = {
  'fence-renderer': StructuredFenceRenderer,
};

export const STREAMDOWN_REHYPE_PLUGINS = [rehypeStructuredFenceRenderer];
