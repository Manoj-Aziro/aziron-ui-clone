import { useEffect, useMemo } from 'react';
import PropTypes from 'prop-types';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createBeautifulMentionNode } from 'lexical-beautiful-mentions';
import { $createTextNode, TextNode } from 'lexical';

/**
 * Plugin that registers a Lexical node transform to convert plain-text
 * configured vault tokens into vault mention nodes as soon as they
 * appear in the tree — this fires synchronously within Lexical's update
 * cycle, so it catches paste events that the setTimeout-based ValueSync
 * plugin cannot reliably intercept.
 */
function VaultMentionConvertPlugin({ mentionData, mentionTriggers = [] }) {
  const [editor] = useLexicalComposerContext();

  const validKeys = useMemo(
    () => new Set((mentionData ?? []).map((item) => item.value).filter(Boolean)),
    [mentionData]
  );
  const allowSlashMentions = Array.isArray(mentionTriggers) && mentionTriggers.includes('/');

  useEffect(() => {
    if (validKeys.size === 0) return;

    return editor.registerNodeTransform(TextNode, (node) => {
      const text = node.getTextContent();

      // Find the earliest occurrence of a configured vault pattern in this node.
      // Lookbehind on the slash pattern prevents matching inside URLs
      // (e.g. example.com/K8_HOST where the slash is preceded by a letter).
      const braceMatch = /\{\{([A-Z_][A-Z0-9_]*)\}\}/.exec(text);
      const slashMatch = allowSlashMentions
        ? /(?<![A-Za-z0-9])\/([A-Z_][A-Z0-9_]+)/.exec(text)
        : null;

      let match = null;
      let varName = null;
      let trigger = null;

      if (braceMatch && slashMatch) {
        if (braceMatch.index <= slashMatch.index) {
          match = braceMatch;
          varName = braceMatch[1];
          trigger = '{{';
        } else {
          match = slashMatch;
          varName = slashMatch[1];
          trigger = '/';
        }
      } else if (braceMatch) {
        match = braceMatch;
        varName = braceMatch[1];
        trigger = '{{';
      } else if (slashMatch) {
        match = slashMatch;
        varName = slashMatch[1];
        trigger = '/';
      }

      if (!match || !validKeys.has(varName)) return;

      const before = text.substring(0, match.index);
      const after = text.substring(match.index + match[0].length);

      const mentionNode = $createBeautifulMentionNode(trigger, varName, {
        id: varName,
        display: varName,
      });

      // Replace this text node with the mention node, then attach any
      // surrounding text. If `after` still contains patterns the transform
      // will run on the newly created afterNode automatically.
      node.replace(mentionNode);
      if (before) mentionNode.insertBefore($createTextNode(before));
      if (after) mentionNode.insertAfter($createTextNode(after));
    });
  }, [allowSlashMentions, editor, validKeys]);

  return null;
}

VaultMentionConvertPlugin.propTypes = {
  mentionData: PropTypes.array,
  mentionTriggers: PropTypes.arrayOf(PropTypes.string),
};

export default VaultMentionConvertPlugin;
