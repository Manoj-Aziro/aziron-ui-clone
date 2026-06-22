import { render, screen } from '@testing-library/react';
import { Settings } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';

import SettingsTabList from '../SettingsTabList';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key, fallback) => fallback || key }),
}));

vi.mock('@/components/ui/tabs', () => ({
  TabsList: ({ children, ...props }) => (
    <div data-testid="tabs-list" {...props}>
      {children}
    </div>
  ),
  TabsTrigger: ({ children, value, ...props }) => (
    <button type="button" data-testid={`tab-${value}`} {...props}>
      {children}
    </button>
  ),
}));

describe('SettingsTabList', () => {
  it('renders settings heading and description', () => {
    render(<SettingsTabList tabs={[]} />);

    expect(screen.getByText('Settings')).toBeInTheDocument();
    expect(screen.getByText('Manage your preferences')).toBeInTheDocument();
  });

  it('renders tab triggers with icons and labels', () => {
    const tabs = [
      { value: 'account', label: 'Account', icon: Settings },
      { value: 'support', label: 'Support', icon: Settings },
    ];

    render(<SettingsTabList tabs={tabs} />);

    expect(screen.getByTestId('tab-account')).toBeInTheDocument();
    expect(screen.getByTestId('tab-support')).toBeInTheDocument();
    expect(screen.getByText('Account')).toBeInTheDocument();
    expect(screen.getByText('Support')).toBeInTheDocument();
  });
});
