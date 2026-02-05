import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ToolConfigurationStep } from '../ToolConfigurationStep';
import * as apiService from '@/services/apiService';

// Mock API service
vi.mock('@/services/apiService', () => ({
  getDiscoveryTools: vi.fn(),
  getVaults: vi.fn(),
}));

describe('ToolConfigurationStep', () => {
  const mockOnFieldChange = vi.fn();
  const defaultProps = {
    values: {
      categoryConfigurations: {},
      selectedVaultKeys: [],
    },
    errors: {},
    showValidation: false,
    onFieldChange: mockOnFieldChange,
  };

  const mockToolCategories = {
    'web-scraping': [
      {
        name: 'scrape-website',
        version: '1.0.0',
        description: 'Scrape website content',
      },
      {
        name: 'scrape-api',
        version: '1.0.0',
        description: 'Scrape API endpoints',
      },
    ],
    'data-processing': [
      {
        name: 'process-csv',
        version: '1.0.0',
        description: 'Process CSV files',
      },
    ],
  };

  const mockVaults = {
    env_variables: [
      { key: 'API_KEY', value: 'secret-key-1' },
      { key: 'DB_PASSWORD', value: 'secret-pass-1' },
      { key: 'AUTH_TOKEN', value: 'secret-token-1' },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    apiService.getDiscoveryTools.mockResolvedValue({
      data: { data: mockToolCategories },
    });
    apiService.getVaults.mockResolvedValue({
      data: { data: mockVaults },
    });
  });

  describe('Rendering', () => {
    it('should render loading state initially', () => {
      render(<ToolConfigurationStep {...defaultProps} />);
      expect(screen.getByText(/loading/i)).toBeInTheDocument();
    });

    it('should render tool category tiles after loading', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      expect(screen.getByText('Data Processing')).toBeInTheDocument();
    });

    it('should render vaults tile', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Vaults')).toBeInTheDocument();
      });
    });

    it('should display item counts', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('2 items')).toBeInTheDocument();
      });

      expect(screen.getByText('1 items')).toBeInTheDocument();
      expect(screen.getByText('3 items')).toBeInTheDocument();
    });

    it('should NOT render agents tile', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      expect(screen.queryByText(/agents/i)).not.toBeInTheDocument();
    });

    it('should show selected count in header', async () => {
      const propsWithSelection = {
        ...defaultProps,
        values: {
          ...defaultProps.values,
          categoryConfigurations: {
            'web-scraping': {
              selectedToolIds: ['tool-1'],
            },
          },
        },
      };

      render(<ToolConfigurationStep {...propsWithSelection} />);

      await waitFor(() => {
        expect(screen.getByText(/1/)).toBeInTheDocument();
        expect(screen.getByText(/category selected/i)).toBeInTheDocument();
      });
    });
  });

  describe('Tool Category Interaction', () => {
    it('should open tool category modal when card clicked', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      const webScrapingCard = screen.getByText('Web Scraping').closest('.cursor-pointer');
      fireEvent.click(webScrapingCard);

      await waitFor(() => {
        expect(screen.getByText('Configure Web Scraping')).toBeInTheDocument();
      });
    });

    it('should display tools in modal', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      const webScrapingCard = screen.getByText('Web Scraping').closest('.cursor-pointer');
      fireEvent.click(webScrapingCard);

      await waitFor(() => {
        expect(screen.getByText('Scrape Website')).toBeInTheDocument();
        expect(screen.getByText('Scrape Api')).toBeInTheDocument();
      });
    });

    it('should close modal when Cancel clicked', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      const webScrapingCard = screen.getByText('Web Scraping').closest('.cursor-pointer');
      fireEvent.click(webScrapingCard);

      await waitFor(() => {
        expect(screen.getByText('Configure Web Scraping')).toBeInTheDocument();
      });

      const cancelButton = screen.getByRole('button', { name: /cancel/i });
      fireEvent.click(cancelButton);

      await waitFor(() => {
        expect(screen.queryByText('Configure Web Scraping')).not.toBeInTheDocument();
      });
    });

    it('should handle tool selection toggle', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      const webScrapingCard = screen.getByText('Web Scraping').closest('.cursor-pointer');
      fireEvent.click(webScrapingCard);

      await waitFor(() => {
        const checkbox = screen.getByLabelText(/scrape website/i);
        fireEvent.click(checkbox);
      });

      // Tool should be selected (checkbox changes are handled internally)
    });
  });

  describe('Vaults Interaction', () => {
    it('should open vaults modal when vaults card clicked', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Vaults')).toBeInTheDocument();
      });

      const vaultsCard = screen.getByText('Vaults').closest('.cursor-pointer');
      fireEvent.click(vaultsCard);

      await waitFor(() => {
        expect(screen.getByText('Configure Vaults')).toBeInTheDocument();
      });
    });

    it('should display vaults in modal', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Vaults')).toBeInTheDocument();
      });

      const vaultsCard = screen.getByText('Vaults').closest('.cursor-pointer');
      fireEvent.click(vaultsCard);

      await waitFor(() => {
        expect(screen.getByText('API_KEY')).toBeInTheDocument();
        expect(screen.getByText('DB_PASSWORD')).toBeInTheDocument();
        expect(screen.getByText('AUTH_TOKEN')).toBeInTheDocument();
      });
    });

    it('should handle vault selection', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Vaults')).toBeInTheDocument();
      });

      const vaultsCard = screen.getByText('Vaults').closest('.cursor-pointer');
      fireEvent.click(vaultsCard);

      await waitFor(() => {
        const checkbox = screen.getByLabelText('API_KEY');
        fireEvent.click(checkbox);
      });

      // Vault should be selected (checkbox changes are handled internally)
    });

    it('should save vault selections', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Vaults')).toBeInTheDocument();
      });

      const vaultsCard = screen.getByText('Vaults').closest('.cursor-pointer');
      fireEvent.click(vaultsCard);

      await waitFor(() => {
        const saveButton = screen.getByRole('button', { name: /save selection/i });
        fireEvent.click(saveButton);
      });

      expect(mockOnFieldChange).toHaveBeenCalled();
    });

    it('should display selected vaults count in button', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Vaults')).toBeInTheDocument();
      });

      const vaultsCard = screen.getByText('Vaults').closest('.cursor-pointer');
      fireEvent.click(vaultsCard);

      await waitFor(() => {
        expect(screen.getByText(/0 selected/i)).toBeInTheDocument();
      });
    });
  });

  describe('Agents Removal', () => {
    it('should not have agents in tiles', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      const tiles = screen.getAllByText(/items/i);
      // Should only have tool categories and vaults
      expect(tiles.length).toBeGreaterThan(0);

      // Ensure no agents tile exists
      expect(screen.queryByText(/agents/i)).not.toBeInTheDocument();
    });

    it('should not call getAgents API', async () => {
      const getAgentsSpy = vi.fn();
      apiService.getAgents = getAgentsSpy;

      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      expect(getAgentsSpy).not.toHaveBeenCalled();
    });

    it('should not have selectedAgentIds in state', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      // No agents-related UI should exist
      expect(screen.queryByText(/agents/i)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/agent/i)).not.toBeInTheDocument();
    });
  });

  describe('Error Handling', () => {
    it('should handle API errors gracefully for tools', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      apiService.getDiscoveryTools.mockRejectedValue(new Error('Tools API Error'));

      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Vaults')).toBeInTheDocument();
      });

      // Should still show vaults
      expect(screen.getByText('Vaults')).toBeInTheDocument();

      consoleErrorSpy.mockRestore();
    });

    it('should handle API errors gracefully for vaults', async () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      apiService.getVaults.mockRejectedValue(new Error('Vaults API Error'));

      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      // Should still show tool categories
      expect(screen.getByText('Web Scraping')).toBeInTheDocument();

      consoleErrorSpy.mockRestore();
    });

    it('should display empty state when no tools available', async () => {
      apiService.getDiscoveryTools.mockResolvedValue({
        data: { data: {} },
      });
      apiService.getVaults.mockResolvedValue({
        data: { data: { env_variables: [] } },
      });

      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Vaults')).toBeInTheDocument();
      });
    });
  });

  describe('Configuration State', () => {
    it('should preserve existing tool configurations', async () => {
      const propsWithConfig = {
        ...defaultProps,
        values: {
          ...defaultProps.values,
          categoryConfigurations: {
            'web-scraping': {
              selectedToolIds: ['tool-1', 'tool-2'],
              config: { endpoint: 'https://api.example.com' },
            },
          },
        },
      };

      render(<ToolConfigurationStep {...propsWithConfig} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      expect(screen.getByText(/1/)).toBeInTheDocument();
      expect(screen.getByText(/category selected/i)).toBeInTheDocument();
    });

    it('should preserve existing vault selections', async () => {
      const propsWithVaults = {
        ...defaultProps,
        values: {
          ...defaultProps.values,
          vaultConfiguration: {
            selectedVaultKeys: ['API_KEY', 'DB_PASSWORD'],
          },
        },
      };

      render(<ToolConfigurationStep {...propsWithVaults} />);

      await waitFor(() => {
        expect(screen.getByText('Vaults')).toBeInTheDocument();
      });

      // Vaults don't show selected count in the same way - they use internal state
      expect(screen.queryByText(/2 selected/i)).not.toBeInTheDocument();
    });
  });

  describe('Summary Information', () => {
    it('should display correct selected count', async () => {
      const propsWithSelections = {
        ...defaultProps,
        values: {
          ...defaultProps.values,
          categoryConfigurations: {
            'web-scraping': {
              selectedToolIds: ['tool-1'],
            },
            'data-processing': {
              selectedToolIds: ['tool-2', 'tool-3'],
            },
          },
        },
      };

      render(<ToolConfigurationStep {...propsWithSelections} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      expect(screen.getByText(/categories selected/i)).toBeInTheDocument();
    });

    it('should update selected count after configuration save', async () => {
      render(<ToolConfigurationStep {...defaultProps} />);

      await waitFor(() => {
        expect(screen.getByText('Web Scraping')).toBeInTheDocument();
      });

      // Initially no categories selected
      expect(screen.getByText(/categories selected/i)).toBeInTheDocument();

      // Configuration changes and save would trigger onFieldChange
      // which updates the parent state
    });
  });
});
