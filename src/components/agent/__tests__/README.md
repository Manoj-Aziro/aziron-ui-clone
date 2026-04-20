# Agent Chat Sidebar Tests

This directory contains test suites for the Agent Chat Sidebar component.

## Test Files

### `AgentChatSidebar.resize.test.jsx`

Comprehensive test coverage for the chat input resize functionality and 50% height constraint feature implemented in the `task/chat-input-height` branch.

#### Test Coverage

##### 1. **Resize Handle Visibility and Interaction**

- ✅ Renders resize handle with proper ARIA attributes
- ✅ Applies cursor-ns-resize class for visual indication
- ✅ Shows grip indicator with 4 dots for better discoverability

##### 2. **Resize Drag Behavior**

- ✅ Prevents default browser behavior on mousedown
- ✅ Sets isResizing state correctly during drag operation
- ✅ Increases editor height when dragging upward
- ✅ Decreases editor height when dragging downward
- ✅ Cleans up event listeners properly on mouseup

##### 3. **50% Height Constraint During Resize**

- ✅ Limits editor growth to 50% of chat section height
- ✅ Accounts for file preview thumbnails in calculations
- ✅ Uses initial non-editor height to prevent flickering
- ✅ Maintains stable measurements throughout drag operation

##### 4. **Editor Height Reset with File Changes**

- ✅ Resets editor height to 0 when all files are removed
- ✅ Constrains editor height when files are added
- ✅ Uses requestAnimationFrame for deferred DOM measurements
- ✅ Properly cleans up requestAnimationFrame on unmount

##### 5. **Edge Cases and Error Handling**

- ✅ Handles missing chatSectionRef gracefully
- ✅ Handles missing footerWrapperRef without errors
- ✅ Clamps negative extra height to 0 (no negative values)
- ✅ Maintains constraint with very small chat sections

##### 6. **Visual Feedback During Resize**

- ✅ Applies primary color styling during active resize
- ✅ Shows border line with hover and drag state changes
- ✅ Transitions smoothly between states

##### 7. **Integration with Save to Knowledge Hub**

- ✅ Accounts for KB section height in resize calculations
- ✅ Reduces available editor space when KB section is expanded

### `approval-card-visibility.test.js`

Tests for the human approval card visibility logic.

### `HumanApprovalCard.test.jsx`

Tests for the human approval card component functionality.

## Running Tests

### Run all agent component tests:

```bash
npm test src/components/agent
```

### Run only resize tests:

```bash
npm test AgentChatSidebar.resize
```

### Run with coverage:

```bash
npm test -- --coverage src/components/agent
```

### Watch mode:

```bash
npm test -- --watch src/components/agent
```

## Key Features Tested

### Resize Functionality

The resize handle allows users to dynamically adjust the chat input height by dragging up or down. Tests verify:

- The drag operation responds correctly to mouse events
- Height changes are clamped appropriately
- Visual feedback is provided during interaction

### 50% Height Constraint

When additional footer content (file previews, Save to KB section) is present, the **total footer height** (including the editor) is constrained to 50% of the available chat section height. Tests verify:

- The constraint is enforced during drag operations
- File uploads trigger automatic height adjustments
- Calculations account for all footer content dynamically

### Flicker Prevention

The resize logic captures the initial non-editor footer height at drag start and uses it consistently throughout the drag operation. Tests verify:

- No layout flickering occurs during resize
- Measurements remain stable even if DOM changes during drag
- The UI remains smooth and responsive

## Mocked Dependencies

The test suite mocks the following dependencies to isolate the resize functionality:

- Voice conversation hooks
- Vault management hooks
- Mobile detection hooks
- Resizable layout hooks
- Redux store and actions
- API services
- Translation hooks
- Toast notifications

## Test Utilities

### `renderWithProviders`

Custom render function that wraps the component with necessary providers:

- Redux Provider with mock store
- React Router BrowserRouter

### `createMockStore`

Factory function to create a Redux store with customizable initial state for testing different scenarios.

## Coverage Goals

These tests aim to achieve:

- 100% coverage of the resize functionality
- 100% coverage of height constraint logic
- Complete edge case handling
- Integration testing with related features (file uploads, KB section)

## Future Enhancements

Potential areas for additional test coverage:

- Integration tests with actual file upload flow
- Performance testing for rapid resize operations
- Accessibility testing for keyboard navigation
- Touch/mobile gesture support
