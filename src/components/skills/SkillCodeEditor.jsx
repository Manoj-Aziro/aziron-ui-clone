import PropTypes from 'prop-types';
import { useEffect, useRef } from 'react';
import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';

const baseExtensions = () => [
  lineNumbers(),
  highlightActiveLine(),
  highlightActiveLineGutter(),
  highlightSelectionMatches(),
  history(),
  drawSelection(),
  dropCursor(),
  rectangularSelection(),
  foldGutter(),
  bracketMatching(),
  closeBrackets(),
  indentOnInput(),
  indentUnit.of('  '),
  EditorView.lineWrapping,
  syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
  keymap.of([
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...searchKeymap,
    ...historyKeymap,
    ...foldKeymap,
    indentWithTab,
  ]),
];

const editorTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      fontSize: '13px',
      backgroundColor: 'rgb(15 23 42)',
      color: 'rgb(226 232 240)',
    },
    '.cm-scroller': {
      fontFamily:
        'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
      lineHeight: '1.6',
      overflow: 'auto',
    },
    '.cm-content': {
      minHeight: '100%',
      padding: '14px 0',
      caretColor: '#93c5fd',
    },
    '.cm-gutters': {
      backgroundColor: 'rgb(15 23 42)',
      borderRight: '1px solid rgb(51 65 85)',
      color: 'rgb(100 116 139)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(59, 130, 246, 0.14)',
      color: '#bfdbfe',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(59, 130, 246, 0.08)',
    },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
      backgroundColor: 'rgba(96, 165, 250, 0.35)',
    },
    '.cm-cursor': {
      borderLeftColor: '#bfdbfe',
    },
    '&.cm-focused': {
      outline: 'none',
    },
  },
  { dark: true }
);

const languageExtension = (language) => {
  if (language === 'markdown') return markdown();
  if (language === 'python') return python();
  return [];
};

export function SkillCodeEditor({ value, onChange, language = 'text', readOnly = false }) {
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const languageCompartmentRef = useRef(new Compartment());

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!hostRef.current) return undefined;

    const updateListener = EditorView.updateListener.of((viewUpdate) => {
      if (viewUpdate.docChanged) {
        onChangeRef.current?.(viewUpdate.state.doc.toString());
      }
    });

    const state = EditorState.create({
      doc: value ?? '',
      extensions: [
        ...baseExtensions(),
        editorTheme,
        languageCompartmentRef.current.of(languageExtension(language)),
        updateListener,
        ...(readOnly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : []),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const currentValue = view.state.doc.toString();
    if (currentValue !== (value ?? '')) {
      view.dispatch({
        changes: { from: 0, to: currentValue.length, insert: value ?? '' },
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    view.dispatch({
      effects: languageCompartmentRef.current.reconfigure(languageExtension(language)),
    });
  }, [language]);

  return <div ref={hostRef} className="h-full min-h-0" />;
}

SkillCodeEditor.propTypes = {
  value: PropTypes.string.isRequired,
  onChange: PropTypes.func,
  language: PropTypes.string,
  readOnly: PropTypes.bool,
};
