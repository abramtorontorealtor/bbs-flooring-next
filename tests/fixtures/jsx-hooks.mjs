// Test-only module hooks for rendering real components with react-dom/server (tests/trade-cards.test.mjs):
// JSX is compiled with sucrase (Tailwind's own dependency), relative imports may leave the extension
// out, and what needs a running site is swapped for a stand-in: who is signed in
// (globalThis.__testUser), the address bar, next/image, and analytics.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transform } from 'sucrase';

const js = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const STUBS = {
  '@/lib/auth-context': js('export const useAuth = () => ({ user: globalThis.__testUser || null, isLoadingAuth: false });'),
  '@/components/analytics': js('export const Analytics = new Proxy({}, { get: () => () => {} }); const none = () => ({}); export { none as setEnhancedUserData, none as splitName, none as toE164 };'),
  'next/navigation': js(`export const useSearchParams = () => new URLSearchParams(globalThis.__testSearch || '');
    export const useRouter = () => ({ push() {}, replace() {} }); export const usePathname = () => globalThis.__testPath || '/';`),
};
const IMAGE = js(`import React from ${JSON.stringify(pathToFileURL(createRequire(import.meta.url).resolve('react')).href)};
  export default ({ src, alt }) => React.createElement('img', { src, alt });`);

export async function resolve(specifier, context, nextResolve) {
  if (STUBS[specifier]) return { url: STUBS[specifier], shortCircuit: true };
  if (specifier.endsWith('.css')) return { url: js(''), shortCircuit: true };
  if (specifier === 'next/image') return { url: IMAGE, shortCircuit: true };
  if (/^next\/\w+$/.test(specifier)) return nextResolve(`${specifier}.js`, context);
  if (/^\.\.?\//.test(specifier) && context.parentURL?.startsWith('file:') && !context.parentURL.includes('/node_modules/')) {
    const base = fileURLToPath(new URL(specifier, context.parentURL));
    for (const ext of ['', '.js', '.jsx']) {
      if (existsSync(base + ext) && statSync(base + ext).isFile()) return nextResolve(pathToFileURL(base + ext).href, context);
    }
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('file:') && url.endsWith('.jsx') && !url.includes('/node_modules/')) {
    const { code } = transform(readFileSync(fileURLToPath(url), 'utf8'), { transforms: ['jsx'], jsxRuntime: 'automatic', production: true });
    return { format: 'module', source: code, shortCircuit: true };
  }
  if (url.startsWith('file:') && url.endsWith('.json') && context.importAttributes?.type !== 'json') { // the bundler needs no 'type: json'
    return { format: 'module', source: `export default ${readFileSync(fileURLToPath(url), 'utf8')};`, shortCircuit: true };
  }
  return nextLoad(url, context);
}
