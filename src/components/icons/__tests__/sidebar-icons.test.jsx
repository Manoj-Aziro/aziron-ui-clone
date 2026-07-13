import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('lucide-react', () => ({
  Brain: (props) => <svg data-testid="brain-icon" {...props} />,
}));

import {
  ComputerIcon,
  ConnectorsIcon,
  InvoiceIcon,
  KeyIcon,
  ResourcesIcon,
  StorageIcon,
  TemplatesIcon,
  TextFileIcon,
  UsageIcon,
  WorkflowIcon,
} from '../sidebar-icons';

describe('sidebar icon components', () => {
  it('renders all svg icon components with default classes and forwarded props', () => {
    const { container } = render(
      <div>
        <ComputerIcon data-testid="computer-icon" />
        <ConnectorsIcon data-testid="connectors-icon" />
        <KeyIcon data-testid="key-icon" />
        <ResourcesIcon data-testid="resources-icon" />
        <TemplatesIcon data-testid="templates-icon" />
        <TextFileIcon data-testid="text-file-icon" />
        <UsageIcon data-testid="usage-icon" />
        <InvoiceIcon data-testid="invoice-icon" />
        <WorkflowIcon data-testid="workflow-icon" />
      </div>
    );

    const ids = [
      'computer-icon',
      'connectors-icon',
      'key-icon',
      'resources-icon',
      'templates-icon',
      'text-file-icon',
      'usage-icon',
      'invoice-icon',
      'workflow-icon',
    ];

    for (const id of ids) {
      const icon = screen.getByTestId(id);
      expect(icon).toHaveClass('h-4');
      expect(icon).toHaveClass('w-4');
      expect(icon).toHaveAttribute('aria-hidden', 'true');
      expect(icon).toHaveAttribute('focusable', 'false');
    }

    expect(container.querySelectorAll('path').length).toBeGreaterThan(0);
  });

  it('applies custom className branch and renders storage icon via Brain', () => {
    render(<StorageIcon className="custom-storage" data-testid="storage-icon" />);

    const icon = screen.getByTestId('storage-icon');
    expect(icon).toHaveClass('h-4');
    expect(icon).toHaveClass('w-4');
    expect(icon).toHaveClass('custom-storage');
    expect(icon).toHaveAttribute('stroke-width', '1.5');
    expect(icon.tagName.toLowerCase()).toBe('svg');
  });
});
