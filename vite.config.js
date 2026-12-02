import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const serverModules = path.resolve(import.meta.dirname, 'server/node_modules')

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      'mysql2/promise': path.join(serverModules, 'mysql2/promise.js'),
      dotenv: path.join(serverModules, 'dotenv/lib/main.js'),
      express: path.join(serverModules, 'express/index.js'),
      cors: path.join(serverModules, 'cors/lib/index.js'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
            return 'vendor-react'
          }
          if (id.includes('node_modules/motion') || id.includes('node_modules/framer-motion')) {
            return 'vendor-motion'
          }
          if (id.includes('node_modules/sql.js')) {
            return 'vendor-sqljs'
          }
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.js'],
    setupFiles: ['./tests/helpers/vitestSetup.js'],
    env: {
      TZ: 'America/Sao_Paulo',
    },
  },
})
