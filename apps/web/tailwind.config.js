/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Mesa de atlas: fundo claro e frio, tinta azul-petróleo escura.
        paper: '#E9EDEF',
        card: '#FFFFFF',
        ink: '#16232D',
        muted: '#53606B',
        faint: '#687580',
        line: '#D8DFE3',
        wash: '#F3F6F7',
        // Alfinete de mapa: o único destaque (seleção, ao vivo, foco).
        pin: '#D2452F',
        'pin-soft': '#FBE7E3',
        ocean: '#5E89AC',
      },
      fontFamily: {
        sans: ['"Archivo Variable"', 'Archivo', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        panel: '0 1px 2px rgba(22,35,45,.06), 0 12px 32px -8px rgba(22,35,45,.18)',
        lift: '0 1px 1px rgba(22,35,45,.08), 0 4px 12px -2px rgba(22,35,45,.14)',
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
          '25%': { backgroundColor: '#FBE7E3' },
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
