/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        jee: {
          navy: '#0F172A',
          navyLight: '#1E293B',
          navyDark: '#0A0F1D',
          blue: '#2563EB',
          blueHover: '#1D4ED8',
          blueLight: '#DBEAFE',
          accent: '#38BDF8',
          emerald: '#10B981',
          emeraldLight: '#D1FAE5',
          coral: '#EF4444',
          coralLight: '#FEE2E2',
          amber: '#F59E0B',
          amberLight: '#FEF3C7',
          purple: '#8B5CF6',
          purpleLight: '#EDE9FE',
          slate: '#64748B',
          border: '#334155',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        math: ['KaTeX_Math', 'Cambria Math', 'serif'],
      }
    },
  },
  plugins: [],
};