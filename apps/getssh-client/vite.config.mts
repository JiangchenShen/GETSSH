import { defineConfig, type Plugin } from 'vite'
import electron from 'vite-plugin-electron'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const appEdition = process.env.GETSSH_EDITION?.toLowerCase() === 'lite' ? 'lite' : 'fusion'
const isLiteBuild = !process.env.VITEST && appEdition === 'lite'
const editionDefine = process.env.VITEST ? undefined : {
  __GETSSH_EDITION__: JSON.stringify(appEdition),
  __GETSSH_IS_FUSION__: JSON.stringify(appEdition !== 'lite'),
  __GETSSH_IS_LITE__: JSON.stringify(appEdition === 'lite'),
}

const LITE_MAIN_STUBS: Record<string, string> = {
  '/electron/main/handlers/aiHandler.ts': 'export function registerAiHandlers() {}\n',
  '/electron/main/handlers/mcpHandler.ts': 'export function registerMcpHandlers() {}\n',
  '/electron/main/services/AgentExecutor.ts': 'export function registerAgentHandlers() {}\n',
  '/electron/main/services/mcp/McpManager.ts': 'export const mcpManager = { init: async () => {}, stopAll: async () => {} };\n',
  '/electron/main/services/chatStorageManager.ts': 'export const ChatStorageManager = { init() {} };\n',
}

const LITE_RENDERER_STUBS: Record<string, string> = {
  '/src/components/AiCenter.tsx': 'export const AiCenter = () => null;\n',
  '/src/components/AiSettingsModal.tsx': 'export const AiSettingsModal = () => null;\n',
  '/src/components/settings/tabs/AiIntegrationsTab.tsx': 'export const AiIntegrationsTab = () => null;\n',
  '/src/components/command-center/CommandCenterAiChat.tsx': 'export const CommandCenterAiChat = () => null;\n',
}

/**
 * Strips AI, MCP, and local AI history modules at bundle time for LITE builds.
 * Inactive in FUSION builds and Vitest runs.
 */
function liteEditionStrip(target: 'main' | 'renderer'): Plugin {
  const stubs = target === 'main' ? LITE_MAIN_STUBS : LITE_RENDERER_STUBS
  return {
    name: `getssh-lite-strip-${target}`,
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!isLiteBuild) return null
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      if (!resolved) return null
      const normalized = resolved.id.replace(/\\/g, '/')
      for (const suffix of Object.keys(stubs)) {
        if (normalized.endsWith(suffix)) return `\0lite-stub:${suffix}`
      }
      return null
    },
    load(id) {
      if (!isLiteBuild || !id.startsWith('\0lite-stub:')) return null
      return stubs[id.slice('\0lite-stub:'.length)] ?? null
    },
  }
}

// Node looks up the nearest package.json of every CommonJS entry to learn its module type. The
// sandboxed plugin worker may read only its own directory, and since Node 24.21 (Electron 44) an
// unreadable parent package.json is fatal, so the worker's directory carries its own.
function workerPackageScope(): Plugin {
  return {
    name: 'getssh-worker-package-scope',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'package.json', source: '{ "type": "commonjs" }\n' })
    },
  }
}

export default defineConfig({
  base: './',
  define: editionDefine,
  build: {
    chunkSizeWarningLimit: 2000,
    // dist/.vite/license.md: the licenses of the bundled dependencies, for THIRD_PARTY_NOTICES.txt
    // (scripts/third-party-notices.cjs). Not packaged itself.
    license: true,
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'zustand',
      'zustand/middleware',
      'zustand/react/shallow',
      'immer',
      'framer-motion',
      'lucide-react',
      'i18next',
      'react-i18next',
      '@xterm/xterm',
      '@xterm/addon-fit',
      '@xterm/addon-webgl',
      '@xterm/addon-web-links',
      '@xterm/addon-search',
    ],
  },
  plugins: [
    liteEditionStrip('renderer'),
    tailwindcss(),
    react(),
    electron([
      {
        entry: {
          index: 'electron/main/index.ts',
          'plugin-host': 'electron/main/plugin-host.ts',
          'plugin-sandbox': 'electron/main/services/plugin/PluginProcessSandbox.ts',
          'plugin-page-protocol': 'electron/main/services/plugin/pluginPageProtocol.ts',
        },
        vite: {
          define: editionDefine,
          build: {
            minify: true,
            license: true,
            rollupOptions: {
              external: ['ssh2', 'node-pty', /rust-core/],
            },
            outDir: 'dist-electron/main',
          },
          plugins: [liteEditionStrip('main'), workerPackageScope()],
        },
      },
      {
        entry: 'electron/preload/index.ts',
        onstart(options) {
          options.reload()
        },
        vite: {
          define: editionDefine,
          build: {
            minify: true,
            license: true,
            outDir: 'dist-electron/preload',
          },
        },
      },
      // The preload of renderer.js pages, a build of its own: a sandboxed preload is one file and
      // cannot load a chunk it would share with the window's preload.
      {
        entry: 'electron/preload/pluginRenderer.ts',
        // A rebuild applies to renderer.js pages started afterwards; nothing to restart.
        onstart() {},
        vite: {
          build: {
            minify: true,
            license: true,
            outDir: 'dist-electron/plugin-preload',
          },
        },
      },
    ]),
  ],
})
