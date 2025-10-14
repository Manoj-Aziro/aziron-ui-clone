const baseConfig = {
  supportsInteractivity: true,
  fontTypes: {
    default: {
      fontFamily: 'Segoe UI, Inter, sans-serif',
      fontSizes: {
        small: 12,
        default: 14,
        medium: 16,
        large: 18,
        extraLarge: 22,
      },
      fontWeights: {
        lighter: 200,
        default: 400,
        bolder: 700,
      },
    },
    monospace: {
      fontFamily: 'Menlo, Consolas, monospace',
      fontSizes: {
        small: 12,
        default: 14,
        medium: 16,
        large: 18,
        extraLarge: 22,
      },
      fontWeights: {
        lighter: 200,
        default: 400,
        bolder: 700,
      },
    },
  },
  spacing: {
    small: 6,
    default: 12,
    medium: 18,
    large: 24,
    extraLarge: 36,
    padding: 16,
  },
  actions: {
    buttonSpacing: 8,
    actionsOrientation: 'horizontal',
    actionAlignment: 'stretch',
  },
  // Add CSS styles for better text wrapping
  cssClassNamePrefix: 'ac-',
  imageBaseUrl: '',
};

const defaultForegrounds = {
  light: { default: '#1f2937', subtle: '#6b7280' }, // gray-800 / gray-500
  dark: { default: '#ffffff', subtle: '#d1d5db' }, // white / gray-300 for better contrast
};

const separatorColor = {
  light: '#d1d5db', // gray-300
  dark: '#2a2f36',
};

const baseForegrounds = {
  accent: { default: '#3b82f6', subtle: '#60a5fa' },
};

const darkModeForegrounds = {
  accent: { default: '#60a5fa', subtle: '#93c5fd' }, // lighter blue for dark mode
};

const createHostConfig = (mode = 'light') => {
  const palette = mode === 'dark' ? 'dark' : 'light';

  return {
    ...baseConfig,
    separator: {
      lineThickness: 1,
      lineColor: separatorColor[palette],
    },
    containerStyles: {
      default: {
        backgroundColor: 'transparent',
        foregroundColors: {
          default: defaultForegrounds[palette],
          ...(mode === 'dark' ? darkModeForegrounds : baseForegrounds),
        },
      },
    },
  };
};

export default createHostConfig;
