/** @type {import('tailwindcss').Config} */

const withAlpha = (variable) => {
  return ({ opacityValue }) => {
    // If an explicit opacity modifier is used (e.g., bg-sidebar-accent/50)
    if (opacityValue !== undefined) {
      return `oklch(from ${variable} l c h / ${opacityValue})`;
    }
    // Safe default fallback color
    return `oklch(from ${variable} l c h / alpha)`;
  };
};

export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{js,jsx}', './node_modules/streamdown/dist/*.js'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
      },
      fontSize: {
        'az-2xl': 'var(--font-az-lg, 1.406rem)', // 22.5px
      },
      zIndex: {
        29: '29',
        30: '30',
        50: '50',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      boxShadow: {
        // Pulse steer-composer / active-surface focus glow (mission-control).
        'pulse-glow': 'var(--pulse-glow)',
      },
      keyframes: {
        // Soft expanding ring used by the Flows error indicator dot.
        'flow-pulse-ring': {
          '0%, 100%': {
            boxShadow: '0 0 0 0 color-mix(in oklch, var(--destructive) 45%, transparent)',
          },
          '50%': {
            boxShadow: '0 0 0 4px color-mix(in oklch, var(--destructive) 0%, transparent)',
          },
        },
        // Diagonal light sheen that sweeps across the Flow card identity tile on hover.
        'flow-tile-sheen': {
          '0%': { transform: 'translateX(-130%)', opacity: '0' },
          '30%': { opacity: '1' },
          '100%': { transform: 'translateX(130%)', opacity: '0' },
        },
      },
      animation: {
        'flow-pulse-ring': 'flow-pulse-ring 1.8s ease-in-out infinite',
        'flow-tile-sheen': 'flow-tile-sheen 0.6s ease 0.02s 1',
      },
      colors: {
        'az-primary': 'var(--az-primary, #4468AE)',
        'az-secondary': 'var(--az-secondary, #222B36)',
        background: withAlpha('var(--background)'),
        foreground: withAlpha('var(--foreground)'),
        card: {
          DEFAULT: withAlpha('var(--card)'),
          foreground: withAlpha('var(--card-foreground)'),
        },
        popover: {
          DEFAULT: withAlpha('var(--popover)'),
          foreground: withAlpha('var(--popover-foreground)'),
        },
        primary: {
          DEFAULT: withAlpha('var(--primary)'),
          foreground: withAlpha('var(--primary-foreground)'),
        },
        secondary: {
          DEFAULT: withAlpha('var(--secondary)'),
          foreground: withAlpha('var(--secondary-foreground)'),
        },
        muted: {
          DEFAULT: withAlpha('var(--muted)'),
          foreground: withAlpha('var(--muted-foreground)'),
        },
        accent: {
          DEFAULT: withAlpha('var(--accent)'),
          foreground: withAlpha('var(--accent-foreground)'),
        },
        success: {
          DEFAULT: withAlpha('var(--success)'),
          foreground: withAlpha('var(--success-foreground)'),
        },
        info: {
          DEFAULT: withAlpha('var(--info)'),
          foreground: withAlpha('var(--info-foreground)'),
        },
        warning: {
          DEFAULT: withAlpha('var(--warning)'),
          foreground: withAlpha('var(--warning-foreground)'),
        },
        destructive: {
          DEFAULT: withAlpha('var(--destructive)'),
          foreground: withAlpha('var(--destructive-foreground)'),
        },
        border: withAlpha('var(--border)'),
        input: withAlpha('var(--input)'),
        ring: withAlpha('var(--ring)'),
        chart: {
          1: withAlpha('var(--chart-1)'),
          2: withAlpha('var(--chart-2)'),
          3: withAlpha('var(--chart-3)'),
          4: withAlpha('var(--chart-4)'),
          5: withAlpha('var(--chart-5)'),
        },
        sidebar: {
          DEFAULT: withAlpha('var(--sidebar)'),
          foreground: withAlpha('var(--sidebar-foreground)'),
          primary: withAlpha('var(--sidebar-primary)'),
          'primary-foreground': withAlpha('var(--sidebar-primary-foreground)'),
          accent: withAlpha('var(--sidebar-accent)'),
          'accent-foreground': withAlpha('var(--sidebar-accent-foreground)'),
          border: withAlpha('var(--sidebar-border)'),
          ring: withAlpha('var(--sidebar-ring)'),
        },
        'tooltip-secondary': '#D4D4D4',
        'tooltip-foreground': '#0A0A0A',
        //semantic colors
        'az-accent': 'var(--az-accent, #0D1117)',
        'az-dialog': '#161B22',
        'tab-hover': 'rgba(69, 123, 229, 0.1)',
        //typography
        'tx-az-primary': 'var(--tx-az-primary, #F0F6FC)',
        'tx-az-primary-10': 'var(--tx-az-primary-10, #E0E6FF)',

        //borders
        'br-az-primary': 'var(--br-az-primary, #30363D)',
      },
    },
  },
  plugins: [
    require('tailwindcss-animate'),
    require('@tailwindcss/container-queries'),
    require('@tailwindcss/typography'),
  ],
};
