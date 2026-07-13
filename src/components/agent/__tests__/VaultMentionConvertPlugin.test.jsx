import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Capture the transform callback registered by the plugin so we can invoke it
// directly against fake TextNodes and exercise every branch.
let registeredTransform = null;
const unregister = vi.fn();

const fakeEditor = {
  registerNodeTransform: vi.fn((_nodeClass, cb) => {
    registeredTransform = cb;
    return unregister;
  }),
};

vi.mock('@lexical/react/LexicalComposerContext', () => ({
  useLexicalComposerContext: () => [fakeEditor],
}));

vi.mock('lexical-beautiful-mentions', () => ({
  $createBeautifulMentionNode: vi.fn(() => ({
    insertBefore: vi.fn(),
    insertAfter: vi.fn(),
  })),
}));

vi.mock('lexical', () => {
  class TextNode {}
  return {
    TextNode,
    $createTextNode: vi.fn((t) => ({ __text: t })),
  };
});

import { $createBeautifulMentionNode } from 'lexical-beautiful-mentions';
import { $createTextNode } from 'lexical';
import VaultMentionConvertPlugin from '../VaultMentionConvertPlugin';

const MENTION_DATA = [
  { value: 'API_KEY', display: 'API_KEY' },
  { value: 'K8_HOST', display: 'K8_HOST' },
  { value: '', display: 'blank' },
];

function makeNode(text) {
  return {
    __text: text,
    getTextContent: () => text,
    replace: vi.fn(),
  };
}

function renderPlugin(mentionData = MENTION_DATA, mentionTriggers = ['{{']) {
  return render(
    <VaultMentionConvertPlugin mentionData={mentionData} mentionTriggers={mentionTriggers} />
  );
}

describe('VaultMentionConvertPlugin', () => {
  beforeEach(() => {
    registeredTransform = null;
    vi.clearAllMocks();
  });

  it('renders nothing and registers a node transform when there are valid keys', () => {
    const { container } = renderPlugin();
    expect(container.firstChild).toBeNull();
    expect(fakeEditor.registerNodeTransform).toHaveBeenCalledTimes(1);
    expect(typeof registeredTransform).toBe('function');
  });

  it('does not register a transform when mentionData is empty', () => {
    renderPlugin([]);
    expect(fakeEditor.registerNodeTransform).not.toHaveBeenCalled();
  });

  it('does not register a transform when mentionData is undefined', () => {
    render(<VaultMentionConvertPlugin />);
    expect(fakeEditor.registerNodeTransform).not.toHaveBeenCalled();
  });

  it('does not register a transform when all values are blank', () => {
    renderPlugin([{ value: '' }, { display: 'x' }]);
    expect(fakeEditor.registerNodeTransform).not.toHaveBeenCalled();
  });

  it('converts a {{VAR}} brace token into a mention node', () => {
    renderPlugin();
    const node = makeNode('{{API_KEY}}');
    registeredTransform(node);
    expect($createBeautifulMentionNode).toHaveBeenCalledWith('{{', 'API_KEY', {
      id: 'API_KEY',
      display: 'API_KEY',
    });
    expect(node.replace).toHaveBeenCalled();
  });

  it('converts a /VAR slash token into a mention node', () => {
    renderPlugin(MENTION_DATA, ['/', '{{']);
    const node = makeNode('/API_KEY');
    registeredTransform(node);
    expect($createBeautifulMentionNode).toHaveBeenCalledWith('/', 'API_KEY', expect.any(Object));
  });

  it('prefers the brace token when it appears before the slash token', () => {
    renderPlugin(MENTION_DATA, ['/', '{{']);
    const node = makeNode('{{API_KEY}} and /K8_HOST');
    registeredTransform(node);
    expect($createBeautifulMentionNode).toHaveBeenCalledWith('{{', 'API_KEY', expect.any(Object));
  });

  it('prefers the slash token when it appears before the brace token', () => {
    renderPlugin(MENTION_DATA, ['/', '{{']);
    const node = makeNode('/K8_HOST then {{API_KEY}}');
    registeredTransform(node);
    expect($createBeautifulMentionNode).toHaveBeenCalledWith('/', 'K8_HOST', expect.any(Object));
  });

  it('attaches surrounding text via insertBefore and insertAfter', () => {
    const mentionNode = { insertBefore: vi.fn(), insertAfter: vi.fn() };
    $createBeautifulMentionNode.mockReturnValueOnce(mentionNode);
    renderPlugin();
    const node = makeNode('hello {{API_KEY}} world');
    registeredTransform(node);
    expect(node.replace).toHaveBeenCalledWith(mentionNode);
    expect(mentionNode.insertBefore).toHaveBeenCalled();
    expect(mentionNode.insertAfter).toHaveBeenCalled();
    expect($createTextNode).toHaveBeenCalledWith('hello ');
    expect($createTextNode).toHaveBeenCalledWith(' world');
  });

  it('does nothing when the token is not a known key', () => {
    renderPlugin();
    const node = makeNode('{{UNKNOWN}}');
    registeredTransform(node);
    expect($createBeautifulMentionNode).not.toHaveBeenCalled();
    expect(node.replace).not.toHaveBeenCalled();
  });

  it('does nothing when there is no token at all', () => {
    renderPlugin();
    const node = makeNode('plain text with no tokens');
    registeredTransform(node);
    expect($createBeautifulMentionNode).not.toHaveBeenCalled();
  });

  it('ignores slash tokens preceded by a letter or digit (URLs)', () => {
    renderPlugin(MENTION_DATA, ['/', '{{']);
    const node = makeNode('example.com/K8_HOST');
    registeredTransform(node);
    expect($createBeautifulMentionNode).not.toHaveBeenCalled();
  });

  it('cleans up the transform on unmount', () => {
    const { unmount } = renderPlugin();
    unmount();
    expect(unregister).toHaveBeenCalled();
  });
});
