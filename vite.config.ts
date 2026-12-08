import { appendFile } from 'node:fs/promises'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import pkg from './package.json' with { type: 'json' }

// Cue dev server. Port 5176 to avoid colliding with Pulse (5174),
// Glance (5175), and any default Vite (5173) when running side by side.
// Receives src/dev-log.ts events from the phone and appends them as JSONL to
// dev-log.local, so a session on real glasses can be read on the dev machine.
function cueDevLog(): Plugin {
  return {
    name: 'cue-dev-log',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__cue-devlog', (req, res) => {
        let body = ''
        req.on('data', chunk => { body += chunk })
        req.on('end', () => {
          void appendFile('dev-log.local', body.replace(/\n/g, ' ') + '\n').catch(() => {})
          res.statusCode = 204
          res.end()
        })
      })
    },
  }
}

// Vite inlines every VITE_* value the code references, and a production build
// reads .env.local and .env.production.local too. A key set there would ship
// inside cue.ehpk, so refuse the build instead.
function refuseSecretsInBuild(mode: string): void {
  const leaked = Object.entries(loadEnv(mode, process.cwd(), 'VITE_'))
    .filter(([name, value]) => /KEY|TOKEN|SECRET|PASSWORD/i.test(name) && value.trim() !== '')
    .map(([name]) => name)
  if (leaked.length > 0) {
    throw new Error(`${leaked.join(', ')} set for a ${mode} build and would be baked into the package. Keys belong in .env.development.local only.`)
  }
}

export default defineConfig(({ command, mode }) => {
  if (command === 'build' && mode !== 'development') refuseSecretsInBuild(mode)
  return {
    plugins: [cueDevLog()],
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    server: {
      host: '0.0.0.0',
      port: 5176,
    },
  }
})
