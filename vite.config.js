import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: true,
    port: 3000,
  },
  build: {
    rollupOptions: {
      output: {
        // Vendor separado do código do app: firebase/react quase nunca
        // mudam entre deploys, então o celular reaproveita o cache deles
        // e só baixa o chunk do app (antes, qualquer ajuste invalidava
        // os ~900 KB inteiros do bundle principal). O lucide NÃO entra
        // aqui de propósito (14 dez 2026): com todos os ícones do app
        // num chunk só, ele ia inteiro no preload da abertura (13,6 KB
        // gzip) mesmo com a maioria dos desenhos em telas sob demanda;
        // solto, cada tela carrega só os seus ícones e a abertura fica
        // ~8 KB gzip mais leve.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          // Storage/Messaging só entram por import dinâmico (foto/push):
          // chunk separado, fora do preload da abertura. A ordem importa:
          // as dependências compartilhadas (@firebase/util, component,
          // logger, installations, app, auth, firestore, app-check) são
          // fixadas no chunk principal ANTES — sem isso elas caíam no
          // chunk extra e o principal passava a importá-lo, voltando
          // tudo para o preload (testado em 13 dez 2026).
          if (
            id.includes('@firebase/util') ||
            id.includes('@firebase/component') ||
            id.includes('@firebase/logger') ||
            id.includes('@firebase/installations') ||
            id.includes('@firebase/app') ||
            id.includes('@firebase/auth') ||
            id.includes('@firebase/firestore') ||
            id.includes('@firebase/webchannel-wrapper')
          ) return 'firebase'
          if (
            id.includes('@firebase/storage') ||
            id.includes('@firebase/messaging') ||
            id.includes('/firebase/storage/') ||
            id.includes('/firebase/messaging/')
          ) return 'firebase-extra'
          if (id.includes('@firebase') || id.includes('/firebase/')) return 'firebase'
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/')
          ) {
            return 'react'
          }
          return undefined
        },
      },
    },
  },
})
