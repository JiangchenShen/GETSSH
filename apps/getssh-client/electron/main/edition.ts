export type AppEdition = 'fusion' | 'lite';

/**
 * Resolves the compiled GETSSH edition ('fusion' or 'lite').
 * Build-time Vite `define` injects `__GETSSH_EDITION__`; tests and dev fall back to `process.env.GETSSH_EDITION` or `'fusion'`.
 */
export function getAppEdition(): AppEdition {
  if (typeof __GETSSH_EDITION__ === 'string') {
    return __GETSSH_EDITION__ === 'lite' ? 'lite' : 'fusion';
  }
  return process.env.GETSSH_EDITION?.toLowerCase() === 'lite' ? 'lite' : 'fusion';
}

export function isLiteEdition(): boolean {
  return getAppEdition() === 'lite';
}

export function isFusionEdition(): boolean {
  return getAppEdition() !== 'lite';
}
