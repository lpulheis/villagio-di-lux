export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      boxShadow: {
        soft: '0 20px 60px rgba(15, 23, 42, 0.08)',
      },
      colors: {
        emerald: {
          50: '#ecf5f7',
          100: '#d7e9ed',
          200: '#b5d5dc',
          300: '#89b9c5',
          400: '#5794a5',
          500: '#327486',
          600: '#245e70',
          700: '#1f4d5c',
          800: '#1b3d49',
          900: '#17323c',
          950: '#0f242c',
        },
        brand: {
          50: '#ecf5f7',
          100: '#d7e9ed',
          500: '#327486',
          600: '#245e70',
        },
      },
    },
  },
  plugins: [],
};
