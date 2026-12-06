/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0a0507', panel: '#15100f', panel2: '#1e1716', line: 'rgba(255,255,255,0.08)',
        ink: '#f6f1ef', mute: '#b3a8a4', dim: '#6f625d',
        acc: '#e63946', lime: '#a8d94a', bad: '#ff4d4d', teal: '#7fd4c1', gold: '#f2c14e',
      },
      fontFamily: {
        sans: ['"Segoe UI"', 'system-ui', 'sans-serif'],
        display: ['"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"Consolas"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
}
