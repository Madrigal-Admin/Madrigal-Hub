/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}', '../shared/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#1c2230',
        slate: {
          925: '#0f1420',
        },
        brand: {
          50: '#f1f5fb',
          100: '#e7edf8',
          200: '#cbd8ee',
          300: '#9fb6da',
          400: '#6d8fc6',
          500: '#4a74b8',
          600: '#2f5da8',
          700: '#234882',
          800: '#1b3868',
          900: '#132647',
        },
        clay: {
          500: '#c96f4a',
          600: '#b25a37',
        },
      },
      fontWeight: { bold: '600', extrabold: '700' },
      fontFamily: {
        display: ['Figtree', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        sans: ['Figtree', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
