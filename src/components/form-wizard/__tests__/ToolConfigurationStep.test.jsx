import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { ToolConfigurationStep } from '../ToolConfigurationStep';
import apiClient from '@/lib/apiClient';
import { renderWithQueryClient } from '../../../../tests/utils/renderWithQueryClient';

vi.mock('@/lib/apiClient', () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock('../ConfigurationDialog', () => ({
  ConfigurationDialog: ({ activeTile, onClose, onFieldChange }) =>
    activeTile ? (
      <div data-testid="config-dialog">
        <div>{`Configure ${activeTile.display_name}`}</div>
        <button
          type="button"
          onClick={() =>
            onFieldChange?.('categoryConfigurations', {
              [activeTile.category_name]: {
                selectedToolIds: [activeTile.tools?.[0]?.id || 'mock-tool'],
              },
            })
          }
        >
          Save mock config
        </button>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    ) : null,
}));

describe('ToolConfigurationStep', () => {
  const mockOnFieldChange = vi.fn();

  const defaultProps = {
    values: {
      categoryConfigurations: {},
    },
    onFieldChange: mockOnFieldChange,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    apiClient.get.mockResolvedValue({
      data: {
        tools: [
          { name: 'scrape-website', category: 'web-scraping' },
          { name: 'extract-data', category: 'web-scraping' },
          { name: 'send-email', category: 'communication' },
        ],
      },
    });
  });

  it('renders loading state initially', () => {
    renderWithQueryClient(<ToolConfigurationStep {...defaultProps} />);
    expect(screen.getByText(/loading categories/i)).toBeInTheDocument();
  });

  it('renders categories after loading and groups tools by category', async () => {
    renderWithQueryClient(<ToolConfigurationStep {...defaultProps} />);

    expect(await screen.findByText('Web Scraping')).toBeInTheDocument();
    expect(screen.getByText('Communication')).toBeInTheDocument();
    expect(screen.getByText(/2\s+tools?/i)).toBeInTheDocument();
    expect(screen.getByText(/1\s+tool/i)).toBeInTheDocument();
  });

  it('opens configuration dialog when clicking the configure action', async () => {
    renderWithQueryClient(<ToolConfigurationStep {...defaultProps} />);

    const configureButton = await screen.findByLabelText('Configure Web Scraping');
    fireEvent.click(configureButton);

    expect(await screen.findByTestId('config-dialog')).toBeInTheDocument();
    expect(screen.getByText('Configure Web Scraping')).toBeInTheDocument();
  });

  it('passes configuration updates from dialog to onFieldChange', async () => {
    renderWithQueryClient(<ToolConfigurationStep {...defaultProps} />);

    const configureButton = await screen.findByLabelText('Configure Web Scraping');
    fireEvent.click(configureButton);

    fireEvent.click(await screen.findByRole('button', { name: /save mock config/i }));

    expect(mockOnFieldChange).toHaveBeenCalledWith(
      'categoryConfigurations',
      expect.objectContaining({
        'web-scraping': expect.objectContaining({ selectedToolIds: ['scrape-website'] }),
      })
    );
  });

  it('renders empty state when API returns no tools', async () => {
    apiClient.get.mockResolvedValueOnce({ data: { tools: [] } });

    renderWithQueryClient(<ToolConfigurationStep {...defaultProps} />);

    expect(await screen.findByText(/no tool categories are available yet/i)).toBeInTheDocument();
  });

  it('renders error state when API call fails', async () => {
    apiClient.get.mockRejectedValueOnce(new Error('network failure'));

    renderWithQueryClient(<ToolConfigurationStep {...defaultProps} />);

    await waitFor(() => {
      expect(
        screen.getByText(/failed to load tool categories\. please try again later\./i)
      ).toBeInTheDocument();
    });
  });

  it('reconstructs category configurations from raw categories and allowed tools', async () => {
    const propsWithRaw = {
      ...defaultProps,
      values: {
        categoryConfigurations: {},
        rawToolCategories: ['web-scraping'],
        rawAllowedTools: ['scrape-website'],
      },
    };

    renderWithQueryClient(<ToolConfigurationStep {...propsWithRaw} />);

    await waitFor(() => {
      expect(mockOnFieldChange).toHaveBeenCalledWith(
        'categoryConfigurations',
        expect.objectContaining({
          'web-scraping': expect.objectContaining({
            selectedToolIds: ['scrape-website'],
          }),
        })
      );
    });
  });

  it('does not reconstruct when raw category is unknown to the schema', async () => {
    const propsWithUnknown = {
      ...defaultProps,
      values: {
        categoryConfigurations: {},
        rawToolCategories: ['nonexistent-category'],
        rawAllowedTools: ['scrape-website'],
      },
    };

    renderWithQueryClient(<ToolConfigurationStep {...propsWithUnknown} />);

    // Wait for tiles to load, then assert no reconstruction was dispatched.
    await screen.findByText('Web Scraping');
    expect(mockOnFieldChange).not.toHaveBeenCalled();
  });

  it('does not reconstruct when configurations already exist', async () => {
    const propsWithExisting = {
      ...defaultProps,
      values: {
        categoryConfigurations: {
          'web-scraping': { selectedToolIds: ['scrape-website'] },
        },
        rawToolCategories: ['web-scraping'],
        rawAllowedTools: ['scrape-website'],
      },
    };

    renderWithQueryClient(<ToolConfigurationStep {...propsWithExisting} />);

    await screen.findByText('Web Scraping');
    expect(mockOnFieldChange).not.toHaveBeenCalled();
  });

  it('closes the configuration dialog when close is triggered', async () => {
    renderWithQueryClient(<ToolConfigurationStep {...defaultProps} />);

    const configureButton = await screen.findByLabelText('Configure Web Scraping');
    fireEvent.click(configureButton);

    expect(await screen.findByTestId('config-dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /close/i }));

    await waitFor(() => {
      expect(screen.queryByTestId('config-dialog')).not.toBeInTheDocument();
    });
  });

  it('removes an existing configuration when tile delete action is used', async () => {
    const propsWithConfig = {
      ...defaultProps,
      values: {
        categoryConfigurations: {
          'web-scraping': {
            selectedToolIds: ['scrape-website'],
          },
        },
      },
    };

    renderWithQueryClient(<ToolConfigurationStep {...propsWithConfig} />);

    const deleteButton = await screen.findByLabelText('Remove Web Scraping');
    fireEvent.click(deleteButton);

    expect(mockOnFieldChange).toHaveBeenCalledWith('categoryConfigurations', {});
  });
});
