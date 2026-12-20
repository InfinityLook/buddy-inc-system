import { useEffect, useRef } from 'react';
import { EditorState, Extension } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { autocompletion, closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { indentOnInput, bracketMatching, syntaxHighlighting, defaultHighlightStyle } from '@codemirror/language';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { sql } from '@codemirror/lang-sql';
import { python } from '@codemirror/lang-python';
import { markdown } from '@codemirror/lang-markdown';
import { CodeLanguage } from '../toolsStorage';

interface CodeMirrorHostProps {
  value: string;
  language: CodeLanguage;
  readOnly?: boolean;
  fontSize?: number;
  wrapLines?: boolean;
  onChange: (nextValue: string) => void;
  onSaveShortcut?: () => void;
  onStatsChange?: (stats: { lines: number; chars: number; cursorLine: number; cursorCol: number }) => void;
}

function getLanguageExtension(lang: CodeLanguage): Extension[] {
  switch (lang) {
    case 'html':
      return [html()];
    case 'css':
      return [css()];
    case 'js':
      return [javascript()];
    case 'jsx':
      return [javascript({ jsx: true })];
    case 'ts':
      return [javascript({ typescript: true })];
    case 'tsx':
      return [javascript({ typescript: true, jsx: true })];
    case 'json':
      return [json()];
    case 'sql':
      return [sql()];
    case 'py':
      return [python()];
    case 'md':
      return [markdown()];
    default:
      return [];
  }
}

export function CodeMirrorHost({
  value,
  language,
  readOnly = false,
  fontSize = 13,
  wrapLines = true,
  onChange,
  onSaveShortcut,
  onStatsChange
}: CodeMirrorHostProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSaveShortcut);
  const onStatsRef = useRef(onStatsChange);

  onChangeRef.current = onChange;
  onSaveRef.current = onSaveShortcut;
  onStatsRef.current = onStatsChange;

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const saveKeymap = keymap.of([
      {
        key: 'Mod-s',
        run: () => {
          onSaveRef.current?.();
          return true;
        }
      }
    ]);

    const theme = EditorView.theme(
      {
        '&': {
          backgroundColor: '#0A0D14',
          color: '#E2E8F0',
          height: '100%',
          fontSize: `${fontSize}px`
        },
        '.cm-scroller': {
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
          overflow: 'auto'
        },
        '.cm-gutters': {
          backgroundColor: '#0D1019',
          color: '#64748B',
          borderRight: '1px solid rgba(255,255,255,0.1)'
        },
        '.cm-activeLine, .cm-activeLineGutter': {
          backgroundColor: 'rgba(56, 189, 248, 0.08)'
        },
        '&.cm-focused .cm-selectionBackground, ::selection': {
          backgroundColor: 'rgba(99, 102, 241, 0.35)'
        },
        ...(wrapLines ? { '.cm-content': { whiteSpace: 'pre-wrap', wordBreak: 'break-word' } } : {})
      },
      { dark: true }
    );

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        onChangeRef.current(update.state.doc.toString());
      }
      if (update.docChanged || update.selectionSet) {
        const head = update.state.selection.main.head;
        const line = update.state.doc.lineAt(head);
        onStatsRef.current?.({
          lines: update.state.doc.lines,
          chars: update.state.doc.length,
          cursorLine: line.number,
          cursorCol: head - line.from + 1
        });
      }
    });

    const state = EditorState.create({
      doc: value,
      extensions: [
        saveKeymap,
        keymap.of([
          indentWithTab,
          ...closeBracketsKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...defaultKeymap
        ]),
        lineNumbers(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        history(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        ...getLanguageExtension(language),
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
        theme,
        updateListener
      ]
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;

    const head = state.selection.main.head;
    const line = state.doc.lineAt(head);
    onStatsRef.current?.({
      lines: state.doc.lines,
      chars: state.doc.length,
      cursorLine: line.number,
      cursorCol: head - line.from + 1
    });

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [language, readOnly, fontSize, wrapLines]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value }
      });
    }
  }, [value]);

  return <div ref={containerRef} className="h-full min-h-[380px] w-full overflow-hidden rounded-xl border border-white/10" />;
}
