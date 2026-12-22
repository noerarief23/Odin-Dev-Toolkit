// Kept out of index.html so the CSP can forbid inline scripts
tailwind.config = {
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        valhalla: {
          950: '#020617',
          900: '#0f172a',
          700: '#334155',
          600: '#475569',
        },
        gold: {
          400: '#facc15',
          500: '#eab308',
          600: '#ca8a04',
        },
        crimson: {
          500: '#ef4444',
          600: '#dc2626',
          700: '#b91c1c',
        }
      },
      borderRadius: {
        md: '0.625rem',
        lg: '0.875rem',
        xl: '1.25rem',
        '2xl': '1.75rem',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'SF Pro Text', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      }
    }
  }
}
