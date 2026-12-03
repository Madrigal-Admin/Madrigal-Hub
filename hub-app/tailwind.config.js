/** @type {import('tailwindcss').Config} */
// Tema nouă Madrigal (dec. 2026): antracit + bronz ca accent mic, colțuri mici, text mic, fără bold apăsat.
// Tokenii sunt aceiași în toate aplicațiile — vezi și /assets/tema-shared.css
export default {
  content: ['./index.html', './src/**/*.{js,jsx}', '../shared/**/*.{js,jsx}'],
  theme: {
    borderRadius: {
      none: '0', sm: '4px', DEFAULT: '5px', md: '6px', lg: '7px', xl: '10px', '2xl': '10px', '3xl': '10px', full: '9999px',
    },
    fontSize: {
      xs: ['12px', '16px'], sm: ['13px', '19px'], base: ['14px', '21px'], lg: ['15px', '22px'], xl: ['17px', '24px'],
      '2xl': ['20px', '26px'], '3xl': ['22px', '28px'], '4xl': ['26px', '32px'],
    },
    extend: {
      colors: {
        accent: { DEFAULT: '#26282D', hover: '#3A3D44' },
        cream: '#F0EEE9',
        bronz: '#876B44',
        ink: '#26282D',
        brand: {
          50: '#F4F4F5', 100: '#EEEFF1', 200: '#DFE0E3', 300: '#A0A3AA', 400: '#6B6E75',
          500: '#44464B', 600: '#26282D', 700: '#3A3D44', 800: '#26282D', 900: '#1B1C20',
        },
        slate: {
          50: '#F8F8F9', 100: '#F0F0F2', 200: '#E5E6E8', 300: '#DFE0E3', 400: '#A0A3AA',
          500: '#6B6E75', 600: '#44464B', 700: '#3A3D44', 800: '#26282D', 900: '#1B1C20', 925: '#1B1C20',
        },
        clay: { 500: '#c96f4a', 600: '#b25a37' },
      },
      fontWeight: { semibold: '500', bold: '500', extrabold: '600' },
      fontFamily: {
        display: ['Figtree', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        sans: ['Figtree', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
