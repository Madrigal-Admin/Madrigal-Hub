/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}', '../shared/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Aceiași tokeni ca la HR — vezi și /assets/tema-shared.css
        accent: {
          DEFAULT: '#2F5DA8',
          hover: '#234882',
        },
        cream: '#F6EEDB',
      },
      fontWeight: { bold: '600', extrabold: '700' },
      fontFamily: {
        sans: ['Figtree', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
