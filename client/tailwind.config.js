/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        sidebar: {
          DEFAULT: '#0f1f2e',
          hover: '#1a3347',
          active: '#1e4976',
          border: '#1a3347',
          text: '#8bacc4',
          heading: '#4a7fa8',
        },
        brand: {
          DEFAULT: '#1e6eb5',
          dark: '#155a9a',
          light: '#2d84d1',
        },
        danger: {
          DEFAULT: '#dc2626',
          light: '#fee2e2',
        },
        warning: {
          DEFAULT: '#d97706',
          light: '#fef3c7',
        },
        success: {
          DEFAULT: '#16a34a',
          light: '#dcfce7',
        },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Fira Code"', 'monospace'],
      },
    },
  },
  plugins: [],
}
