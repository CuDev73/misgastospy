/** @type {import('tailwindcss').Config} */
// uptodownpy — tokens de diseño. El color es semántico, no decorativo.
// Regla: verde = contado más bajo | ámbar = cuota más baja | rojo = dato viejo | azul petróleo = acción.
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        fondo: '#FAFAF8',
        superficie: '#FFFFFF',
        texto: {
          DEFAULT: '#1A1A1A',
          secundario: '#6B6B6B',
        },
        borde: '#E5E5E5',
        marca: '#0F4C5C',
        barato: '#1B7F4B',
        cuota: '#B7791F',
        viejo: '#A63A2E',
        'sin-datos': '#8A94A6',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      fontWeight: {
        normal: '400',
        medio: '600',
      },
      fontSize: {
        h1: ['1.5rem', { lineHeight: '1.3', fontWeight: '600' }],
        h2: ['1.25rem', { lineHeight: '1.35', fontWeight: '600' }],
        precio: ['1.25rem', { lineHeight: '1.4', fontWeight: '600' }],
        cuerpo: ['1rem', { lineHeight: '1.5', fontWeight: '400' }],
        small: ['0.875rem', { lineHeight: '1.5', fontWeight: '400' }],
      },
      spacing: {
        // Base de 4 px: 4, 8, 12, 16, 24, 32, 48
        1: '4px',
        2: '8px',
        3: '12px',
        4: '16px',
        6: '24px',
        8: '32px',
        12: '48px',
        barra: '56px',
        control: '48px',
      },
      maxWidth: {
        contenido: '720px',
      },
      borderRadius: {
        tarjeta: '8px',
        boton: '6px',
        input: '6px',
      },
      boxShadow: {
        sutil: '0 1px 2px rgba(0, 0, 0, 0.06)',
      },
    },
  },
  plugins: [],
};
