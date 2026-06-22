import { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import { useTheme } from 'next-themes';
import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  rectangularSelection,
  crosshairCursor,
  dropCursor,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  autocompletion,
  completionKeymap,
  closeBrackets,
  closeBracketsKeymap,
} from '@codemirror/autocomplete';
import {
  bracketMatching,
  indentOnInput,
  foldGutter,
  foldKeymap,
  syntaxHighlighting,
  HighlightStyle,
  indentUnit,
} from '@codemirror/language';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { tags as t } from '@lezer/highlight';
import { python } from '@codemirror/lang-python';
import { markdown } from '@codemirror/lang-markdown';

const baseExtensions = () => [
  lineNumbers(),
  highlightActiveLine(),
  highlightActiveLineGutter(),
  highlightSelectionMatches(),
  history(),
  drawSelection(),
  dropCursor(),
  rectangularSelection(),
  crosshairCursor(),
  foldGutter(),
  bracketMatching(),
  closeBrackets(),
  indentOnInput(),
  autocompletion(),
  indentUnit.of('  '),
  EditorView.lineWrapping,
  keymap.of([
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...searchKeymap,
    ...historyKeymap,
    ...foldKeymap,
    ...completionKeymap,
    indentWithTab,
  ]),
];

const editorTheme = EditorView.theme(
  {
    '&': {
      fontSize: '13px',
      backgroundColor: 'transparent',
      color: 'rgb(244 244 245)',
    },
    '.cm-scroller': {
      fontFamily:
        'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
      lineHeight: '1.6',
    },
    '.cm-content': {
      padding: '12px 0',
      caretColor: '#60a5fa',
    },
    '.cm-gutters': {
      backgroundColor: 'rgba(24, 24, 27, 0.4)',
      borderRight: '1px solid rgb(39 39 42)',
      color: 'rgb(82 82 91)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'rgba(59, 130, 246, 0.08)',
      color: 'rgb(96 165 250)',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(59, 130, 246, 0.05)',
    },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
      backgroundColor: 'rgba(59, 130, 246, 0.25)',
    },
    '.cm-cursor': {
      borderLeftColor: '#60a5fa',
    },
    '&.cm-focused': {
      outline: 'none',
    },
    '.cm-tooltip': {
      backgroundColor: 'rgb(24 24 27)',
      border: '1px solid rgb(63 63 70)',
      color: 'rgb(244 244 245)',
    },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: 'rgba(59, 130, 246, 0.2)',
      color: 'rgb(244 244 245)',
    },
  },
  { dark: true }
);

// Per-theme syntax-highlight palettes. The editor background stays dark for
// every theme — only the syntax colors change to echo the chosen theme accent.
const makeHighlightStyle = (palette) =>
  HighlightStyle.define([
    { tag: [t.keyword, t.modifier, t.controlKeyword, t.operatorKeyword], color: palette.keyword },
    { tag: [t.string, t.special(t.string), t.regexp], color: palette.string },
    { tag: [t.number, t.bool, t.null], color: palette.number },
    {
      tag: [t.comment, t.lineComment, t.blockComment, t.docComment],
      color: palette.comment,
      fontStyle: 'italic',
    },
    {
      tag: [t.function(t.variableName), t.function(t.propertyName)],
      color: palette.function,
    },
    { tag: [t.className, t.typeName, t.namespace], color: palette.type },
    { tag: [t.propertyName], color: palette.property },
    { tag: [t.variableName], color: palette.variable },
    { tag: [t.definition(t.variableName)], color: palette.definition },
    { tag: [t.operator, t.punctuation, t.bracket], color: palette.punctuation },
    { tag: [t.tagName], color: palette.tag },
    { tag: [t.attributeName], color: palette.attribute },
    { tag: [t.heading], color: palette.function, fontWeight: 'bold' },
    { tag: [t.link, t.url], color: palette.string, textDecoration: 'underline' },
    { tag: [t.emphasis], fontStyle: 'italic' },
    { tag: [t.strong], fontWeight: 'bold' },
    { tag: [t.invalid], color: '#f87171' },
  ]);

const HIGHLIGHT_PALETTES = {
  default: {
    keyword: '#c084fc',
    string: '#86efac',
    number: '#fdba74',
    comment: '#71717a',
    function: '#60a5fa',
    type: '#7dd3fc',
    property: '#f0abfc',
    variable: '#e4e4e7',
    definition: '#fde68a',
    punctuation: '#a1a1aa',
    tag: '#fb7185',
    attribute: '#fcd34d',
  },
  graphite: {
    keyword: '#d4d4d8',
    string: '#a3e635',
    number: '#fbbf24',
    comment: '#71717a',
    function: '#e4e4e7',
    type: '#a1a1aa',
    property: '#cbd5e1',
    variable: '#f4f4f5',
    definition: '#fde68a',
    punctuation: '#71717a',
    tag: '#f87171',
    attribute: '#fcd34d',
  },
  orange: {
    keyword: '#fb923c',
    string: '#fde68a',
    number: '#fdba74',
    comment: '#a1a1aa',
    function: '#fbbf24',
    type: '#fcd34d',
    property: '#fed7aa',
    variable: '#fef3c7',
    definition: '#fff7ed',
    punctuation: '#d4d4d8',
    tag: '#f87171',
    attribute: '#fde047',
  },
  amethyst: {
    keyword: '#c4b5fd',
    string: '#a7f3d0',
    number: '#fbcfe8',
    comment: '#a78bfa',
    function: '#a78bfa',
    type: '#ddd6fe',
    property: '#f0abfc',
    variable: '#ede9fe',
    definition: '#fef3c7',
    punctuation: '#a1a1aa',
    tag: '#f472b6',
    attribute: '#fcd34d',
  },
};

const HIGHLIGHT_STYLES = Object.fromEntries(
  Object.entries(HIGHLIGHT_PALETTES).map(([id, palette]) => [id, makeHighlightStyle(palette)])
);

const colorIdFromTheme = (themeName) => {
  if (typeof themeName !== 'string') return 'default';
  const base = themeName.toLowerCase().replace(/-dark$/, '');
  if (base === 'graphite') return 'graphite';
  if (base === 'orange') return 'orange';
  if (base === 'amethyst') return 'amethyst';
  return 'default';
};

const highlightExtensionFor = (themeName) =>
  syntaxHighlighting(HIGHLIGHT_STYLES[colorIdFromTheme(themeName)], { fallback: true });

export const CellEditor = forwardRef(function CellEditor(
  {
    value,
    onChange,
    language = 'python',
    readOnly = false,
    onRun,
    onRunStay,
    onRunInsertBelow,
    onFocus,
    autoFocus = false,
    errorLine = null,
  },
  ref
) {
  const { resolvedTheme, theme } = useTheme();
  const activeTheme = resolvedTheme || theme;
  const hostRef = useRef(null);
  const viewRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const langCompartment = useRef(new Compartment());
  const readOnlyCompartment = useRef(new Compartment());
  const highlightCompartment = useRef(new Compartment());

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!hostRef.current) return undefined;

    const langExt = language === 'markdown' ? markdown() : python();

    const runKeymap = keymap.of([
      {
        key: 'Shift-Enter',
        preventDefault: true,
        run: () => {
          onRun?.();
          return true;
        },
      },
      {
        key: 'Mod-Enter',
        preventDefault: true,
        run: () => {
          onRunStay?.();
          return true;
        },
      },
      {
        key: 'Alt-Enter',
        preventDefault: true,
        run: () => {
          onRunInsertBelow?.();
          return true;
        },
      },
    ]);

    const updateListener = EditorView.updateListener.of((vu) => {
      if (vu.docChanged) {
        const next = vu.state.doc.toString();
        onChangeRef.current?.(next);
      }
      if (vu.focusChanged && vu.view.hasFocus) {
        onFocus?.();
      }
    });

    const state = EditorState.create({
      doc: value ?? '',
      extensions: [
        ...baseExtensions(),
        runKeymap,
        editorTheme,
        highlightCompartment.current.of(highlightExtensionFor(activeTheme)),
        langCompartment.current.of(langExt),
        readOnlyCompartment.current.of(EditorState.readOnly.of(readOnly)),
        updateListener,
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    if (autoFocus) {
      view.focus();
    }

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== (value ?? '')) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value ?? '' },
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const langExt = language === 'markdown' ? markdown() : python();
    view.dispatch({ effects: langCompartment.current.reconfigure(langExt) });
  }, [language]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartment.current.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: highlightCompartment.current.reconfigure(highlightExtensionFor(activeTheme)),
    });
  }, [activeTheme]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || errorLine == null) return;
    const lineCount = view.state.doc.lines;
    if (errorLine < 1 || errorLine > lineCount) return;
    const line = view.state.doc.line(errorLine);
    view.dispatch({
      selection: { anchor: line.from, head: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
    });
    view.focus();
  }, [errorLine]);

  useImperativeHandle(
    ref,
    () => ({
      focus: () => viewRef.current?.focus(),
      getValue: () => viewRef.current?.state.doc.toString() ?? '',
      scrollToLine: (lineNumber) => {
        const view = viewRef.current;
        if (!view) return;
        const lc = view.state.doc.lines;
        if (lineNumber < 1 || lineNumber > lc) return;
        const line = view.state.doc.line(lineNumber);
        view.dispatch({
          selection: { anchor: line.from, head: line.from },
          effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
        });
        view.focus();
      },
    }),
    []
  );

  return <div ref={hostRef} className="cell-editor min-h-[3rem]" />;
});
