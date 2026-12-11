/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // `brand` lê a variável --cor-tema-rgb (definida em index.css
        // como o verde padrão e atualizada pelo AuthContext com a cor do
        // tema equipado na Loja). Assim, equipar o Tema Fogo deixa os
        // verdes do app vermelhos — e tirar o tema volta o verde. O
        // <alpha-value> faz as variantes de opacidade (bg-brand/15,
        // text-brand/80 etc.) seguirem a variável também.
        brand: 'rgb(var(--cor-tema-rgb) / <alpha-value>)',
        darkBg: '#0D0E15',
        cardBg: '#181926',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
