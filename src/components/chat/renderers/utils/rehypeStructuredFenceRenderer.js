import { parseFenceLanguage } from './fenceLanguage';
import { tryParseFencePayload, validateFencePayload } from './fencePayload';
import { getFenceRenderer } from '../registry/fenceRenderers';

const CODE_LANGUAGE_CLASS_REGEX = /^language-(.+)$/;

const getClassList = (properties) => {
  if (!properties) return [];
  if (Array.isArray(properties.className)) return properties.className;
  if (typeof properties.className === 'string') return properties.className.split(/\s+/);
  return [];
};

const findCodeLanguage = (properties) => {
  const classes = getClassList(properties);
  for (const className of classes) {
    const match = className.match(CODE_LANGUAGE_CLASS_REGEX);
    if (match?.[1]) {
      return match[1].trim().toLowerCase();
    }
  }
  return null;
};

const getTextContent = (node) => {
  if (!node) return '';
  if (node.type === 'text') return node.value || '';
  if (!Array.isArray(node.children)) return '';
  return node.children.map((child) => getTextContent(child)).join('');
};

const createStructuredFenceNode = ({ type, version, language, payload, rawCode }) => ({
  type: 'element',
  tagName: 'fence-renderer',
  properties: {
    'data-fence-type': type,
    'data-fence-version': version || '',
    'data-fence-language': language,
    'data-fence-payload': JSON.stringify(payload),
    'data-fence-raw': rawCode,
  },
  children: [],
});

/**
 * Attempts to convert a `<pre><code class="language-...">` node into a
 * structured renderer node.
 *
 * Streaming safety:
 * - Incomplete fences keep rendering as normal markdown code blocks.
 * - Invalid JSON/schema never throws, always falls back to raw code.
 */
export const transformFenceCodeBlock = (preNode) => {
  if (preNode?.type !== 'element' || preNode?.tagName !== 'pre') {
    return null;
  }

  const codeNode = Array.isArray(preNode.children) ? preNode.children[0] : null;
  if (!codeNode || codeNode.type !== 'element' || codeNode.tagName !== 'code') {
    return null;
  }

  const languageToken = findCodeLanguage(codeNode.properties);

  const parsedLanguage = parseFenceLanguage(languageToken);
  if (!parsedLanguage) {
    return null;
  }

  if (!getFenceRenderer(parsedLanguage.type)) {
    return null;
  }

  const rawCode = getTextContent(codeNode);
  const parsedPayload = tryParseFencePayload(rawCode);
  if (!parsedPayload.success) {
    return null;
  }

  const validatedPayload = validateFencePayload(parsedLanguage.type, parsedPayload.data);
  if (!validatedPayload.success) {
    return null;
  }

  return createStructuredFenceNode({
    type: parsedLanguage.type,
    version: parsedLanguage.version,
    language: parsedLanguage.raw,
    payload: validatedPayload.output,
    rawCode,
  });
};

export const rehypeStructuredFenceRenderer = () => (tree) => {
  const visit = (node, parent) => {
    if (!node) return;

    if (node.type === 'element' && node.tagName === 'pre' && parent?.children) {
      const replacement = transformFenceCodeBlock(node);
      if (replacement) {
        const index = parent.children.indexOf(node);
        if (index !== -1) {
          parent.children[index] = replacement;
          return;
        }
      }
    }

    if (!Array.isArray(node.children)) return;
    for (const child of node.children) {
      visit(child, node);
    }
  };

  visit(tree, null);
};

export default rehypeStructuredFenceRenderer;
