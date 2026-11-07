/** @type {import('tailwindcss').Config} */
export default {
  // tema escuro: <html data-theme="dark"> (script no index.html, antes do React)
  darkMode: ['selector', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Cores em variáveis CSS (src/index.css): valores do tema claro e do escuro.
      // Mesa de atlas: fundo claro e frio, tinta azul-petróleo escura; à noite, o inverso.
      colors: {
        paper: 'rgb(var(--pf-paper) / <alpha-value>)',
        card: 'rgb(var(--pf-card) / <alpha-value>)',
        ink: 'rgb(var(--pf-ink) / <alpha-value>)',
        muted: 'rgb(var(--pf-muted) / <alpha-value>)',
        faint: 'rgb(var(--pf-faint) / <alpha-value>)',
        line: 'rgb(var(--pf-line) / <alpha-value>)',
        wash: 'rgb(var(--pf-wash) / <alpha-value>)',
        // Alfinete de mapa: o único destaque (seleção, ao vivo, foco).
        pin: 'rgb(var(--pf-pin) / <alpha-value>)',
        'pin-soft': 'rgb(var(--pf-pin-soft) / <alpha-value>)',
        /** Texto sobre fundo pin. */
        'on-pin': 'rgb(var(--pf-on-pin) / <alpha-value>)',
        ocean: 'rgb(var(--pf-ocean) / <alpha-value>)',
        // Faixas da tabela (Libertadores, Sul-Americana) e vitória: texto + fundo suave.
        good: 'rgb(var(--pf-good) / <alpha-value>)',
        'good-soft': 'rgb(var(--pf-good-soft) / <alpha-value>)',
        info: 'rgb(var(--pf-info) / <alpha-value>)',
        'info-soft': 'rgb(var(--pf-info-soft) / <alpha-value>)',
      },
      fontFamily: {
        sans: ['"Archivo Variable"', 'Archivo', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        panel:
          '0 1px 2px rgb(var(--pf-shadow) / .06), 0 12px 32px -8px rgb(var(--pf-shadow) / var(--pf-shadow-strength))',
        lift: '0 1px 1px rgb(var(--pf-shadow) / .08), 0 4px 12px -2px rgb(var(--pf-shadow) / .14)',
      },
      keyframes: {
        'slide-down': {
          '0%': { opacity: '0', transform: 'translateY(-16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-out': { '0%': { opacity: '1' }, '100%': { opacity: '0' } },
        'fade-in': { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        'score-flash': {
          '0%, 100%': { backgroundColor: 'transparent' },
          '25%': { backgroundColor: 'rgb(var(--pf-pin-soft))' },
        },
        ping: { '75%, 100%': { transform: 'scale(2.4)', opacity: '0' } },
      },
      animation: {
        'slide-down': 'slide-down 380ms cubic-bezier(.2,.8,.2,1) both',
        'fade-out': 'fade-out 300ms ease-in both',
        'fade-in': 'fade-in 450ms ease-out both',
        'score-flash': 'score-flash 1.4s ease-out',
        'pin-ping': 'ping 1.6s cubic-bezier(0,0,.2,1) infinite',
      },
    },
  },
  plugins: [
    // Larguras da Archivo (eixo wdth): condensada para números, expandida para títulos.
    ({ addUtilities }) =>
      addUtilities({
        '.wdth-condensed': { 'font-stretch': '80%' },
        '.wdth-normal': { 'font-stretch': '100%' },
        '.wdth-semi': { 'font-stretch': '112%' },
        '.wdth-wide': { 'font-stretch': '125%' },
      }),
  ],
};
