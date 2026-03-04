// Libraries
import {
  forwardRef,
  useImperativeHandle,
  useCallback,
  useEffect,
  useRef,
  useState,
  useMemo,
} from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { PlainTextPlugin } from '@lexical/react/LexicalPlainTextPlugin';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import {
  BeautifulMentionsPlugin,
  $createBeautifulMentionNode,
  createBeautifulMentionNode,
} from 'lexical-beautiful-mentions';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import {
  $getRoot,
  $createTextNode,
  $getSelection,
  KEY_ENTER_COMMAND,
  COMMAND_PRIORITY_HIGH,
  CLICK_COMMAND,
  $isRangeSelection,
  $createParagraphNode,
} from 'lexical';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

// Local imports
import { CreateVaultDialog } from '@/components/vault/CreateVaultDialog';
import { useVaultValue } from '@/hooks/use-vault-value';
import { debounce } from './utils';

/**
 * Custom Mention Component with hover tooltip showing vault value
 */
const CustomVaultMentionComponent = forwardRef(({ value, children, ...other }, ref) => {
  const [isOpen, setIsOpen] = useState(false);
  const { value: vaultValue, loading, error } = useVaultValue(value, isOpen);

  return (
    <Tooltip open={isOpen} onOpenChange={setIsOpen}>
      <TooltipTrigger asChild>
        <span
          {...other}
          ref={ref}
          className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400"
        >
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        className="max-w-sm break-words bg-tooltip-secondary text-tooltip-foreground"
      >
        {loading && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>Loading...</span>
          </div>
        )}
        {error && !loading && <p className="text-xs text-destructive">Failed to fetch value</p>}
        {vaultValue !== null && !loading && !error && (
          <code className="text-xs whitespace-pre-wrap">{vaultValue || '(empty)'}</code>
        )}
      </TooltipContent>
    </Tooltip>
  );
});

CustomVaultMentionComponent.displayName = 'CustomVaultMentionComponent';

CustomVaultMentionComponent.propTypes = {
  value: PropTypes.string.isRequired,
  children: PropTypes.node,
};

/**
 * Plugin to handle keyboard events
 */
function CustomKeyboardPlugin({ onKeyDown, isMentionMenuOpen }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand(
      KEY_ENTER_COMMAND,
      (event) => {
        // If mention menu is open, let the plugin handle Enter (return false to allow beautiful-mentions)
        if (isMentionMenuOpen.current) {
          return false; // Let beautiful-mentions handle it
        }

        // Allow Shift+Enter for multiline input
        if (event?.shiftKey) {
          return false; // Let Lexical insert newline
        }

        // Otherwise, handle the enter key for sending message
        if (onKeyDown) {
          onKeyDown(event);
          // Return true to prevent Lexical's default behavior (inserting newline)
          return true;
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

function SelectionActionPlugin({ onAddToVault }) {
  const [editor] = useLexicalComposerContext();
  const [selectionState, setSelectionState] = useState(null);

  // Debounced function to show the button
  const showSelectionButton = useMemo(
    () =>
      debounce((selectedText, rect, selectionInfo) => {
        setSelectionState({
          text: selectedText,
          x: rect.left + rect.width / 2,
          y: rect.top,
          selectionInfo,
        });
      }, 200),
    []
  );

  useEffect(() => {
    const removeListener = editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const selection = $getSelection();

        if ($isRangeSelection(selection) && !selection.isCollapsed()) {
          const selectedText = selection.getTextContent().trim();
          if (!selectedText) return;

          const domSelection = window.getSelection();
          if (!domSelection || domSelection.rangeCount === 0) return;

          const range = domSelection.getRangeAt(0);

          // Only store selection info for single-text-node selections
          const isSingleTextNodeSelection =
            selection.anchor.key === selection.focus.key &&
            selection.anchor.type === 'text' &&
            selection.focus.type === 'text';

          const selectionInfo = isSingleTextNodeSelection
            ? {
                nodeKey: selection.anchor.key,
                startOffset: Math.min(selection.anchor.offset, selection.focus.offset),
                endOffset: Math.max(selection.anchor.offset, selection.focus.offset),
              }
            : null;

          showSelectionButton(selectedText, range.getBoundingClientRect(), selectionInfo);
          return;
        }

        // Hide immediately if selection is collapsed or empty
        showSelectionButton.cancel();
        setSelectionState(null);
      });
    });

    return () => {
      showSelectionButton.cancel();
      removeListener();
    };
  }, [editor, showSelectionButton]);

  if (!selectionState) return null;

  return createPortal(
    <div
      className="fixed z-[10000] rounded-md border bg-popover shadow-md"
      style={{
        left: selectionState.x,
        top: selectionState.y - 40,
      }}
    >
      <button
        className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
        onClick={() => {
          onAddToVault(selectionState.text, selectionState.selectionInfo);
          setSelectionState(null);
        }}
      >
        <span className="font-mono text-base">{'{ }'}</span>
        <span>Add to vault</span>
      </button>
    </div>,
    document.body
  );
}

SelectionActionPlugin.propTypes = {
  onAddToVault: PropTypes.func.isRequired,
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
function CustomEditorRefPlugin({ editorRef, editorInstanceRef }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    if (editorInstanceRef) {
      editorInstanceRef.current = editor;
    }
  }, [editor, editorInstanceRef]);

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
  }));

  return null;
}

CustomEditorRefPlugin.propTypes = {
  editorRef: PropTypes.object,
  editorInstanceRef: PropTypes.object,
};

/**
 * Plugin to sync external value changes to the editor
 */

function CustomValueSyncPlugin({ value, mentionData, mentionTrigger }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      editor.update(() => {
        const root = $getRoot();
        const currentText = root.getTextContent();
        const normalizedValue = value ?? '';

        if (currentText === normalizedValue) {
          return;
        }

        root.clear();

        const paragraph = $createParagraphNode();

        if (normalizedValue.length > 0) {
          // Parse the text for mentions and create appropriate nodes
          const mentionRegex = new RegExp(
            `${mentionTrigger.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([A-Z_][A-Z0-9_]{1,})`,
            'g'
          );

          // Create a map of valid mention keys for quick lookup
          const validMentionKeys = new Set(mentionData?.map((item) => item.value) || []);

          let lastIndex = 0;
          let match;

          while ((match = mentionRegex.exec(normalizedValue)) !== null) {
            const mentionKey = match[1];
            const fullMention = match[0]; // e.g., "/POSTGRESQL_PASS"
            const matchStart = match.index;

            // Add text before the mention
            if (matchStart > lastIndex) {
              const textBefore = normalizedValue.substring(lastIndex, matchStart);
              paragraph.append($createTextNode(textBefore));
            }

            // Only create mention node if the key exists in mentionData
            if (validMentionKeys.has(mentionKey)) {
              const mentionNode = $createBeautifulMentionNode(mentionTrigger, mentionKey, {
                id: mentionKey,
                display: mentionKey,
              });
              paragraph.append(mentionNode);
            } else {
              // If not a valid mention, treat as plain text
              paragraph.append($createTextNode(fullMention));
            }

            lastIndex = matchStart + fullMention.length;
          }

          // Add any remaining text after the last mention
          if (lastIndex < normalizedValue.length) {
            const textAfter = normalizedValue.substring(lastIndex);
            paragraph.append($createTextNode(textAfter));
          }
        }

        root.append(paragraph);
        paragraph.selectEnd();
      });
    });

    return () => {
      clearTimeout(timeoutId);
    };
  }, [editor, value, mentionData, mentionTrigger]);

  return null;
}

CustomValueSyncPlugin.propTypes = {
  value: PropTypes.string,
  mentionData: PropTypes.array,
  mentionTrigger: PropTypes.string,
};

/**
 * Custom menu component for mentions dropdown
 */
function MentionsMenuComponent({ menuHeader, isMentionMenuOpenRef, loading, open, ...props }) {
  // These are part of the BeautifulMentions menu component contract.
  void loading;
  void open;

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
      {/* <div className="px-3 py-2 border-b border-border bg-muted/50">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span>{menuHeader}</span>
        </div>
      </div> */}

      {/* Content will be rendered by the plugin */}
      <div className="overflow-y-auto max-h-[200px]">{props.children}</div>

      {/* Footer hint */}
      {/* <div className="px-3 py-1.5 border-t border-border bg-muted/30">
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
      </div> */}
    </div>
  );
}

MentionsMenuComponent.propTypes = {
  menuHeader: PropTypes.string,
  isMentionMenuOpenRef: PropTypes.object,
  children: PropTypes.node,
  style: PropTypes.object,
  loading: PropTypes.bool,
  open: PropTypes.bool,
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
      onVaultCreated,
    },
    ref
  ) => {
    const isMentionMenuOpen = useRef(false);
    const hasTriggerRef = useRef(false);
    const editorInstanceRef = useRef(null);

    // Vault dialog state
    const [vaultDialogOpen, setVaultDialogOpen] = useState(false);
    const [selectedTextForVault, setSelectedTextForVault] = useState('');
    const [selectionInfo, setSelectionInfo] = useState(null);

    // Handle adding selected text to vault
    const handleAddToVault = useCallback((text, selectionData) => {
      setSelectedTextForVault(text);
      setSelectionInfo(selectionData);
      setVaultDialogOpen(true);
    }, []);

    // Handle vault creation success
    const handleVaultCreated = useCallback(
      (vaultData) => {
        setVaultDialogOpen(false);

        // Notify parent component to refresh vault data FIRST
        // This ensures mentionData is updated before we insert the mention node
        if (onVaultCreated) {
          onVaultCreated(vaultData);
        }

        // Replace selected text with mention node
        // Using vaultData directly (not relying on refetched mentionData) to avoid race condition
        if (selectionInfo && editorInstanceRef.current && vaultData?.key) {
          editorInstanceRef.current.update(() => {
            const root = $getRoot();
            const nodes = root.getAllTextNodes();
            // Find the text node that contains the selection
            for (const node of nodes) {
              if (node.getKey() === selectionInfo.nodeKey) {
                const textContent = node.getTextContent();
                const { startOffset, endOffset } = selectionInfo;

                // Split the text into before, mention, and after parts
                const beforeText = textContent.substring(0, startOffset);
                const afterText = textContent.substring(endOffset);

                // Create the mention node using vaultData directly
                const mentionNode = $createBeautifulMentionNode(mentionTrigger, vaultData.key, {
                  id: vaultData.key,
                  display: vaultData.key,
                });

                // Update the text node with the before text
                if (beforeText) {
                  node.setTextContent(beforeText);
                  // Insert mention after the before text
                  node.insertAfter(mentionNode);

                  // Add after text if exists
                  if (afterText) {
                    const afterNode = $createTextNode(afterText);
                    mentionNode.insertAfter(afterNode);
                    // Set cursor after the mention
                    afterNode.select(0, 0);
                  } else {
                    // Add a space after mention for better UX
                    const spaceNode = $createTextNode(' ');
                    mentionNode.insertAfter(spaceNode);
                    spaceNode.select(1, 1);
                  }
                } else {
                  // Replace the entire node
                  node.replace(mentionNode);

                  // Add after text if exists
                  if (afterText) {
                    const afterNode = $createTextNode(afterText);
                    mentionNode.insertAfter(afterNode);
                    afterNode.select(0, 0);
                  } else {
                    // Add a space after mention
                    const spaceNode = $createTextNode(' ');
                    mentionNode.insertAfter(spaceNode);
                    spaceNode.select(1, 1);
                  }
                }
                break;
              }
            }
          });
        }

        setSelectedTextForVault('');
        setSelectionInfo(null);
      },
      [onVaultCreated, selectionInfo, mentionTrigger]
    );

    // Initial editor configuration with custom mention node
    const initialConfig = useMemo(() => {
      const [CustomMentionNode, replacement] = createBeautifulMentionNode(
        CustomVaultMentionComponent
      );

      return {
        namespace: 'CustomMentionsEditor',
        theme: {
          paragraph: 'mb-1',
          text: {
            bold: 'font-bold',
            italic: 'italic',
            underline: 'underline',
          },
          beautifulMentions: {
            '@': 'px-1 mx-px align-baseline inline-block rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300 font-medium cursor-pointer',
            '/': 'px-1 mx-px align-baseline inline-block rounded bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300 font-medium cursor-pointer',
          },
        },
        onError: (error) => {
          console.error('Lexical error:', error);
        },
        nodes: [CustomMentionNode, replacement],
      };
    }, []);

    const handleChange = useCallback(
      (editorState) => {
        editorState.read(() => {
          const root = $getRoot();
          const textContent = root.getTextContent();

          // Call onChange with textContent (display format for UI)
          // Conversion to API format happens in Redux slices
          if (onChange) {
            onChange({
              target: {
                value: textContent,
              },
            });
          }
        });
      },
      [onChange]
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
    const MenuItemComponent = useCallback(
      ({
        selected,
        item,
        /* eslint-disable-next-line no-unused-vars */
        itemValue,
        ...props
      }) => {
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
            {/* <div
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded font-semibold text-xs flex-shrink-0',
                colorPair.bg,
                colorPair.text
              )}
            >
              {firstLetter}
            </div> */}

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{item.data.display}</div>
            </div>
          </button>
        );
      },
      []
    );

    const mentionItems = useMemo(
      () => ({
        [mentionTrigger]: mentionData,
      }),
      [mentionTrigger, mentionData]
    );

    return (
      <TooltipProvider delayDuration={300}>
        <LexicalComposer initialConfig={initialConfig}>
          <div className="relative h-full max-h-full overflow-hidden">
            <PlainTextPlugin
              contentEditable={
                <ContentEditable
                  className={cn(
                    'outline-none h-full max-h-full overflow-y-auto p-2 px-3 pb-2 text-sm',
                    className
                  )}
                  aria-placeholder={placeholder}
                />
              }
              placeholder={
                <div className="absolute top-2 left-3 text-muted-foreground pointer-events-none select-none text-sm">
                  {placeholder}
                </div>
              }
              ErrorBoundary={LexicalErrorBoundary}
            />

            <HistoryPlugin />
            <OnChangePlugin onChange={handleChange} />
            <CustomKeyboardPlugin onKeyDown={onKeyDown} isMentionMenuOpen={isMentionMenuOpen} />
            {mentionData.length > 0 && (
              <CustomTriggerTrackerPlugin
                hasTriggerRef={hasTriggerRef}
                mentionTrigger={mentionTrigger}
              />
            )}
            <CustomEditorRefPlugin editorRef={ref} editorInstanceRef={editorInstanceRef} />
            <CustomValueSyncPlugin
              value={value}
              mentionData={mentionData}
              mentionTrigger={mentionTrigger}
            />
            <SelectionActionPlugin onAddToVault={handleAddToVault} />

            {/* Beautiful Mentions Plugin for slash commands - always render to support dynamic updates */}
            <BeautifulMentionsPlugin
              items={mentionItems}
              menuComponent={MenuComponent}
              menuItemComponent={MenuItemComponent}
              menuItemLimit={false}
              insertOnBlur={false}
              showMentionsOnDelete={false}
            />
          </div>

          {/* Vault Creation Dialog */}
          <CreateVaultDialog
            open={vaultDialogOpen}
            onOpenChange={setVaultDialogOpen}
            onVaultCreated={handleVaultCreated}
            editVault={{ value: selectedTextForVault }}
          />
        </LexicalComposer>
      </TooltipProvider>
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
  onVaultCreated: PropTypes.func,
};

export default CustomMentionsEditor;
