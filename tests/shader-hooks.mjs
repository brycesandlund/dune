import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

// Node needs the two loader conveniences Vite supplies for the browser.
export const shaderHooks = () =>
  registerHooks({
    resolve(name, context, next) {
      if (name.startsWith('@babylonjs/') && !name.endsWith('.js')) name += '.js'
      return next(name, context)
    },
    load(url, context, next) {
      if (!url.endsWith('.glsl?raw')) return next(url, context)
      const source = 'export default ' + JSON.stringify(readFileSync(new URL(url), 'utf8'))
      return { format: 'module', shortCircuit: true, source }
    },
  })
