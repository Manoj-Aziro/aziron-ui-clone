import PropTypes from 'prop-types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Keyboard } from 'lucide-react';

/**
 * KeyboardShortcutsHelp - Modal displaying keyboard shortcuts for document viewer
 */
export default function KeyboardShortcutsHelp({ open, onOpenChange }) {
  const shortcuts = [
    {
      category: 'Zoom Controls',
      items: [
        { keys: ['Ctrl', '+'], description: 'Zoom in' },
        { keys: ['Ctrl', '-'], description: 'Zoom out' },
        { keys: ['Ctrl', '0'], description: 'Reset zoom to 100%' },
      ],
    },
    {
      category: 'Navigation',
      items: [
        { keys: ['Arrow Keys'], description: 'Pan document view' },
        { keys: ['←', '→'], description: 'Navigate between pages (paginated docs)' },
        { keys: ['Page Up'], description: 'Previous page' },
        { keys: ['Page Down'], description: 'Next page' },
        { keys: ['Home'], description: 'Go to first page' },
        { keys: ['End'], description: 'Go to last page' },
      ],
    },
    {
      category: 'Document Interaction',
      items: [
        { keys: ['Tab'], description: 'Navigate between controls' },
        { keys: ['Enter'], description: 'Activate focused button' },
        { keys: ['Esc'], description: 'Close modal or cancel input' },
      ],
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="h-5 w-5" />
            Keyboard Shortcuts
          </DialogTitle>
          <DialogDescription>
            Use these keyboard shortcuts to navigate and control the document viewer efficiently
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 mt-4">
          {shortcuts.map((section) => (
            <div key={section.category}>
              <h3 className="text-sm font-semibold text-foreground mb-3 uppercase tracking-wide">
                {section.category}
              </h3>
              <div className="space-y-2">
                {section.items.map((shortcut, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between py-2 px-3 rounded-md bg-muted/40 hover:bg-muted/60 transition-colors"
                  >
                    <span className="text-sm text-muted-foreground">{shortcut.description}</span>
                    <div className="flex items-center gap-1">
                      {shortcut.keys.map((key, keyIndex) => (
                        <kbd
                          key={keyIndex}
                          className="inline-flex items-center justify-center px-2 py-1 text-xs font-semibold text-foreground bg-background border border-border rounded shadow-sm min-w-[2rem]"
                        >
                          {key}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 pt-4 border-t border-border">
          <p className="text-xs text-muted-foreground">
            <strong>Note:</strong> Some shortcuts may not be available depending on the document
            type and current view mode. Press{' '}
            <kbd className="px-1 py-0.5 text-xs border border-border rounded bg-background">
              Esc
            </kbd>{' '}
            to close this modal.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

KeyboardShortcutsHelp.propTypes = {
  open: PropTypes.bool.isRequired,
  onOpenChange: PropTypes.func.isRequired,
};
