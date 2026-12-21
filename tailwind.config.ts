import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}', './shared/**/*.ts'],
  theme: {
    extend: {
      fontFamily: { display: ['Fredoka Variable', 'system-ui', 'sans-serif'] },
      colors: {
        ink: '#1b1140',
        grape: '#7c3aed',
        bubblegum: '#ff4fa3',
        mango: '#ffb020',
        lime: '#7cdc3a',
        sky: '#2fb7ff',
      },
      boxShadow: {
        pop: '0 8px 0 rgba(27,17,64,.35), 0 18px 30px rgba(27,17,64,.35)',
        glow: '0 0 40px rgba(255,255,255,.35)',
      },
    },
  },
  plugins: [],
};
export default config;
