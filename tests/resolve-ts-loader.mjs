import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const candidates = ['.ts', '.tsx', '.mjs', '.js', '/index.ts', '/index.tsx', '/index.js'];

function resolveExistingFile(basePath) {
  for (const suffix of candidates) {
    const candidate = basePath + suffix;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  let mappedSpecifier = specifier;

  if (specifier.startsWith('@/')) {
    const rel = specifier.slice(2);
    const targetPath = path.join(projectRoot, rel);
    mappedSpecifier = resolveExistingFile(targetPath) ?? pathToFileURL(targetPath).href;
  }

  try {
    return await nextResolve(mappedSpecifier, context);
  } catch (err) {
    if (
      err?.code === 'ERR_MODULE_NOT_FOUND' &&
      (mappedSpecifier.startsWith('./') ||
        mappedSpecifier.startsWith('../') ||
        mappedSpecifier.startsWith('file://'))
    ) {
      const basePath = mappedSpecifier.startsWith('file://')
        ? fileURLToPath(mappedSpecifier)
        : context.parentURL
          ? fileURLToPath(new URL(mappedSpecifier, context.parentURL))
          : null;

      if (basePath) {
        const fallbackUrl = resolveExistingFile(basePath);
        if (fallbackUrl) {
          return nextResolve(fallbackUrl, context);
        }
      }
    }
    throw err;
  }
}