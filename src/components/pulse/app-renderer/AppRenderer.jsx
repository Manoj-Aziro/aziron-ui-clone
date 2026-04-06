/**
 * AppRenderer — root renderer for a Pulse App (AppSpec v3).
 *
 * Props:
 *   app                  — PulseApp record (contains .spec as parsed JSON)
 *   appId                — string app UUID
 *   mockData             — optional {[componentId]: any[]} for pre-provision preview
 *   highlightedComponentIds — optional string[] for refine diff amber-border overlay
 *   initialState         — optional initial AppStateContext key-value map (from URL hash)
 *
 * The component_tree root node is always a container; its children
 * are rendered recursively via AppNode.
 */
import { forwardRef } from 'react';
import AppNode from './AppNode';
import { AppStateProvider } from './AppStateContext';

const AppRenderer = forwardRef(
  ({ app, appId, mockData = null, highlightedComponentIds = [], initialState = {} }, ref) => {
    const spec = app?.app_spec ?? app?.spec;

    if (!spec) {
      return (
        <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
          No spec available
        </div>
      );
    }

    const rawTree = spec.component_tree;

    if (!rawTree) {
      return (
        <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
          No components defined
        </div>
      );
    }

    // component_tree may be an array of root nodes or a single root node object.
    // Normalise to a single root container so AppNode always receives one node.
    const rootNode = Array.isArray(rawTree)
      ? { id: '__root__', type: 'column', layout: 'stack', children: rawTree }
      : rawTree;

    return (
      <AppStateProvider initialState={initialState}>
        <div ref={ref} className="w-full">
          {/* App title + description header */}
          {spec.title && (
            <div className="mb-4">
              <h2 className="text-xl font-semibold tracking-tight text-foreground">{spec.title}</h2>
              {spec.description && (
                <p className="text-sm text-muted-foreground mt-0.5">{spec.description}</p>
              )}
            </div>
          )}

          {/* Component tree */}
          <AppNode
            node={rootNode}
            appId={appId}
            depth={0}
            mockData={mockData}
            highlightedComponentIds={highlightedComponentIds}
          />
        </div>
      </AppStateProvider>
    );
  }
);

AppRenderer.displayName = 'AppRenderer';

export { AppRenderer };
export default AppRenderer;
