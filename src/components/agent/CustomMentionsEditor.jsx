import { forwardRef, useImperativeHandle, useCallback, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { PlainTextPlugin } from '@lexical/react/LexicalPlainTextPlugin';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { BeautifulMentionsPlugin, BeautifulMentionNode } from 'lexical-beautiful-mentions';
import {
  $getRoot,
  $createTextNode,
  $getSelection,
  KEY_ENTER_COMMAND,
  COMMAND_PRIORITY_HIGH,
  CLICK_COMMAND,
} from 'lexical';
import { cn } from '@/lib/utils';

/**
 * Plugin to handle keyboard events
 */
function CustomKeyboardPlugin({ onKeyDown, isMentionMenuOpen }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      KEY_ENTER_COMMAND,
      (event) => {
        // If mention menu is open, let the plugin handle Enter (return true to prevent default)
        if (isMentionMenuOpen.current) {
          return false; // Let beautiful-mentions handle it
        }

        // Otherwise, handle the enter key for sending message
        if (onKeyDown) {
          onKeyDown(event);
        }
        return false;
      },
      COMMAND_PRIORITY_HIGH
    );
  }, [editor, onKeyDown, isMentionMenuOpen]);

  return null;
}

CustomKeyboardPlugin.propTypes = {
  onKeyDown: PropTypes.func,
  isMentionMenuOpen: PropTypes.object,
};

/**
 * Plugin to track mention trigger character and trigger dropdown on click
 */
function CustomTriggerTrackerPlugin({ hasTriggerRef, mentionTrigger }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    // Track changes to detect mention trigger character
    const removeUpdateListener = editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const root = $getRoot();
        const textContent = root.getTextContent();
        hasTriggerRef.current = textContent.includes(mentionTrigger);
      });
    });

    // Function to check and trigger dropdown if cursor is after trigger
    const checkAndTriggerDropdown = () => {
      if (hasTriggerRef.current) {
        editor.update(() => {
          const selection = $getSelection();
          if (selection) {
            const root = $getRoot();
            const textContent = root.getTextContent();

            // Find all trigger positions
            const triggerPositions = [];
            let pos = textContent.indexOf(mentionTrigger);
            while (pos !== -1) {
              triggerPositions.push(pos);
              pos = textContent.indexOf(mentionTrigger, pos + 1);
            }

            if (triggerPositions.length > 0) {
              const anchor = selection.anchor;

              // Get cursor position in the full text
              let cursorOffset = 0;
              const children = root.getChildren();
              let found = false;

              for (const child of children) {
                const childText = child.getTextContent();
                const childChildren = child.getChildren ? child.getChildren() : [];

                for (const node of childChildren) {
                  if (node === anchor.getNode()) {
                    cursorOffset += anchor.offset;
                    found = true;
                    break;
                  }
                  cursorOffset += node.getTextContent().length;
                }

                if (found) break;
                if (childChildren.length === 0) {
                  cursorOffset += childText.length;
                }
              }

              // Check if cursor is right after any trigger (within 5 characters)
              for (const triggerPos of triggerPositions) {
                if (cursorOffset >= triggerPos && cursorOffset <= triggerPos + 5) {
                  // Force re-position cursor to trigger the dropdown
                  try {
                    const node = anchor.getNode();
                    const currentOffset = anchor.offset;
                    // Simulate typing to trigger the mention plugin
                    if (currentOffset > 0) {
                      node.select(currentOffset, currentOffset);
                    }
                  } catch {
                    // Fallback: just ensure cursor is in the right place
                  }
                  break;
                }
              }
            }
          }
        });
      }
    };

    // Listen for click events
    const removeClickListener = editor.registerCommand(
      CLICK_COMMAND,
      () => {
        // Small delay to ensure editor state is updated after click
        setTimeout(checkAndTriggerDropdown, 10);
        return false;
      },
      COMMAND_PRIORITY_HIGH
    );

    // Listen for focus events (when editor regains focus after toggle)
    const removeFocusListener = editor.registerRootListener((rootElement) => {
      if (rootElement) {
        const handleFocus = () => {
          setTimeout(checkAndTriggerDropdown, 10);
        };
        rootElement.addEventListener('focus', handleFocus);

        return () => {
          rootElement.removeEventListener('focus', handleFocus);
        };
      }
    });

    return () => {
      removeUpdateListener();
      removeClickListener();
      removeFocusListener();
    };
  }, [editor, hasTriggerRef, mentionTrigger]);

  return null;
}

CustomTriggerTrackerPlugin.propTypes = {
  hasTriggerRef: PropTypes.object,
  mentionTrigger: PropTypes.string,
};

/**
 * Plugin to expose editor methods via ref
 */
function CustomEditorRefPlugin({ editorRef, mentionTrigger }) {
  const [editor] = useLexicalComposerContext();

  useImperativeHandle(editorRef, () => ({
    focus: () => {
      editor.focus();
    },
    clear: () => {
      editor.update(() => {
        const root = $getRoot();
        root.clear();
      });
    },
    getEditor: () => editor,
    getTextWithMentions: () => {
      let apiText = '';
      editor.getEditorState().read(() => {
        const root = $getRoot();
        const children = root.getChildren();

        children.forEach((child) => {
          const childText = child.getTextContent();
          const childChildren = child.getChildren ? child.getChildren() : [];

          let processedApiText = '';
          childChildren.forEach((node) => {
            if (node.__type === 'beautifulMention') {
              // Extract the mention value
              const mentionValue = node.__value || node.__trigger + node.__value;
              // Remove the trigger character if present
              const cleanValue = mentionValue.startsWith(mentionTrigger)
                ? mentionValue.substring(mentionTrigger.length)
                : mentionValue;
              // API format: {{variable}}
              processedApiText += `{{${cleanValue}}}`;
            } else {
              processedApiText += node.getTextContent();
            }
          });

          // If no children or children didn't process, use the raw text
          apiText += processedApiText || childText;
        });
      });
      return apiText;
    },
  }));

  return null;
}

CustomEditorRefPlugin.propTypes = {
  editorRef: PropTypes.object,
  mentionTrigger: PropTypes.string,
};

/**
 * Plugin to sync external value changes to the editor
 */
function CustomValueSyncPlugin({ value }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    // Use setTimeout to avoid flushSync issues
    setTimeout(() => {
      editor.update(() => {
        const root = $getRoot();
        const currentText = root.getTextContent();

        // Handle empty value (clear the editor)
        if (value === '' || value === null || value === undefined) {
          if (currentText !== '') {
            root.clear();
          }
        } else if (currentText !== value) {
          // Only update if the value has changed
          root.clear();
          const textNode = $createTextNode(value);
          root.append(textNode);
        }
      });
    });
  }, [editor, value]);

  return null;
}

CustomValueSyncPlugin.propTypes = {
  value: PropTypes.string,
};

/**
 * Custom menu component for mentions dropdown
 */
function MentionsMenuComponent({ menuHeader, isMentionMenuOpenRef, ...props }) {
  // Track that menu is open when component mounts/unmounts
  useEffect(() => {
    isMentionMenuOpenRef.current = true;
    return () => {
      isMentionMenuOpenRef.current = false;
    };
  });

  return (
    <div
      {...props}
      style={{
        ...props.style,
        bottom: 'auto',
        top: 'auto',
        transform: 'translateY(calc(-100% - 40px))',
      }}
      className="absolute z-[9999] w-80 rounded-lg border border-border bg-popover shadow-lg overflow-hidden"
    >
      {/* Header */}
      <div className="px-3 py-2 border-b border-border bg-muted/50">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span>{menuHeader}</span>
        </div>
      </div>

      {/* Content will be rendered by the plugin */}
      <div className="overflow-y-auto max-h-[200px]">{props.children}</div>

      {/* Footer hint */}
      <div className="px-3 py-1.5 border-t border-border bg-muted/30">
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono">
              ↑↓
            </kbd>
            Navigate
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono">
              ↵
            </kbd>
            Select
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-background border border-border font-mono">
              Esc
            </kbd>
            Close
          </span>
        </div>
      </div>
    </div>
  );
}

MentionsMenuComponent.propTypes = {
  menuHeader: PropTypes.string,
  isMentionMenuOpenRef: PropTypes.object,
  children: PropTypes.node,
  style: PropTypes.object,
};

/**
 * CustomMentionsEditor - Textarea with slash command autocomplete using lexical-beautiful-mentions
 */
export const CustomMentionsEditor = forwardRef(
  (
    {
      value,
      onChange,
      onKeyDown,
      placeholder,
      className,
      mentionData = [],
      mentionTrigger = '/',
      menuHeader = 'List',
    },
    ref
  ) => {
    const isMentionMenuOpen = useRef(false);
    const hasTriggerRef = useRef(false);
    const hasMentions = mentionData.length > 0;

    // Initial editor configuration
    const initialConfig = {
      namespace: 'CustomMentionsEditor',
      theme: {
        paragraph: 'mb-1',
        text: {
          bold: 'font-bold',
          italic: 'italic',
          underline: 'underline',
        },
        beautifulMentions: {
          '@': 'px-1 mx-px align-baseline inline-block rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300 font-medium',
          '/': 'px-1 mx-px align-baseline inline-block rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300 font-medium',
        },
      },
      onError: (error) => {
        console.error('Lexical error:', error);
      },
      nodes: [BeautifulMentionNode],
    };

    const handleChange = useCallback(
      (editorState) => {
        editorState.read(() => {
          const root = $getRoot();
          const textContent = root.getTextContent();

          // Extract text with mentions in API format
          let apiText = '';

          if (hasMentions) {
            const children = root.getChildren();

            children.forEach((child) => {
              const childChildren = child.getChildren ? child.getChildren() : [];

              let processedApiText = '';
              childChildren.forEach((node) => {
                if (node.__type === 'beautifulMention') {
                  // Extract the mention value
                  const mentionValue = node.__value || node.__trigger + node.__value;
                  // Remove the trigger character if present
                  const cleanValue = mentionValue.startsWith(mentionTrigger)
                    ? mentionValue.substring(mentionTrigger.length)
                    : mentionValue;
                  // API format: {{variable}}
                  processedApiText += `{{${cleanValue}}}`;
                } else {
                  processedApiText += node.getTextContent();
                }
              });

              // If no children or children didn't process, use the raw text
              apiText += processedApiText || child.getTextContent();
            });
          } else {
            apiText = textContent;
          }

          // Call onChange with textContent (display format for UI) and valueWithMentions (API format for backend)
          if (onChange) {
            onChange({
              target: {
                value: textContent,
                valueWithMentions: apiText,
              },
            });
          }
        });
      },
      [onChange, hasMentions, mentionTrigger]
    );

    // Custom menu component wrapper for mentions
    const MenuComponent = useCallback(
      (props) => (
        <MentionsMenuComponent
          menuHeader={menuHeader}
          isMentionMenuOpenRef={isMentionMenuOpen}
          {...props}
        />
      ),
      [menuHeader, isMentionMenuOpen]
    );

    // Custom menu item component
    const MenuItemComponent = useCallback(({ selected, item, ...props }) => {
      // Generate color based on first letter
      const firstLetter = item.data.display?.[0]?.toUpperCase();
      const charCode = firstLetter.charCodeAt(0);

      // Color palette with light backgrounds and dark text
      const colorPairs = [
        { bg: 'bg-blue-100', text: 'text-blue-700' },
        { bg: 'bg-purple-100', text: 'text-purple-700' },
        { bg: 'bg-pink-100', text: 'text-pink-700' },
        { bg: 'bg-red-100', text: 'text-red-700' },
        { bg: 'bg-orange-100', text: 'text-orange-700' },
        { bg: 'bg-yellow-100', text: 'text-yellow-700' },
        { bg: 'bg-green-100', text: 'text-green-700' },
        { bg: 'bg-teal-100', text: 'text-teal-700' },
        { bg: 'bg-cyan-100', text: 'text-cyan-700' },
        { bg: 'bg-indigo-100', text: 'text-indigo-700' },
      ];

      const colorPair = colorPairs[charCode % colorPairs.length];

      return (
        <button
          {...props}
          type="button"
          className={cn(
            'w-full px-3 py-2.5 flex items-center gap-3 text-left transition-colors',
            'hover:bg-accent hover:text-accent-foreground',
            'focus:outline-none focus:bg-accent focus:text-accent-foreground',
            selected && 'bg-accent text-accent-foreground'
          )}
        >
          {/* Avatar with first letter - light background with dark text */}
          <div
            className={cn(
              'flex h-7 w-7 items-center justify-center rounded font-semibold text-xs flex-shrink-0',
              colorPair.bg,
              colorPair.text
            )}
          >
            {firstLetter}
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">{item.data.display}</div>
          </div>
        </button>
      );
    }, []);

    return (
      <LexicalComposer initialConfig={initialConfig}>
        <div className="relative h-full max-h-full overflow-hidden">
          <PlainTextPlugin
            contentEditable={
              <ContentEditable
                className={cn(
                  'outline-none h-full max-h-full overflow-y-auto p-2 px-3 pb-2',
                  className
                )}
                aria-placeholder={placeholder}
                placeholder={
                  <div className="absolute top-2 left-3 text-muted-foreground pointer-events-none select-none">
                    {placeholder}
                  </div>
                }
              />
            }
            ErrorBoundary={LexicalErrorBoundary}
          />

          <HistoryPlugin />
          <OnChangePlugin onChange={handleChange} />
          <CustomKeyboardPlugin onKeyDown={onKeyDown} isMentionMenuOpen={isMentionMenuOpen} />
          {hasMentions && (
            <CustomTriggerTrackerPlugin
              hasTriggerRef={hasTriggerRef}
              mentionTrigger={mentionTrigger}
            />
          )}
          <CustomEditorRefPlugin editorRef={ref} mentionTrigger={mentionTrigger} />
          <CustomValueSyncPlugin value={value} />

          {/* Beautiful Mentions Plugin for slash commands - only if mentions are provided */}
          {hasMentions && (
            <BeautifulMentionsPlugin
              items={{
                [mentionTrigger]: mentionData.map((item) => ({
                  ...item,
                  value: item.value,
                })),
              }}
              menuComponent={MenuComponent}
              menuItemComponent={MenuItemComponent}
              insertOnBlur={false}
              showMentionsOnDelete={false}
            />
          )}
        </div>
      </LexicalComposer>
    );
  }
);

CustomMentionsEditor.displayName = 'CustomMentionsEditor';

CustomMentionsEditor.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  onKeyDown: PropTypes.func,
  placeholder: PropTypes.string,
  className: PropTypes.string,
  mentionData: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.string.isRequired,
      display: PropTypes.string.isRequired,
      value: PropTypes.string,
    })
  ),
  mentionTrigger: PropTypes.string,
  menuHeader: PropTypes.string,
};

export default CustomMentionsEditor;
