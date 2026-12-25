export type AppEdition = 'fusion' | 'lite';

let editionOverride: AppEdition | null = null;

/**
 * Resolves the compiled GETSSH edition ('fusion' or 'lite').
 * Vite injects `__GETSSH_EDITION__` at build time; falls back to `'fusion'` in dev/tests.
 */
export function getAppEdition(): AppEdition {
  if (editionOverride) return editionOverride;
  if (typeof __GETSSH_EDITION__ === 'string') {
    return __GETSSH_EDITION__ === 'lite' ? 'lite' : 'fusion';
  }
  const envEdition = typeof window !== 'undefined' ? window.electronAPI?.getEnvInfo?.()?.edition : undefined;
  return envEdition === 'lite' ? 'lite' : 'fusion';
}

export function isLiteEdition(): boolean {
  return getAppEdition() === 'lite';
}

export function isFusionEdition(): boolean {
  return getAppEdition() !== 'lite';
}

/** Test-only override for verifying both FUSION and LITE UI paths under Vitest. */
export function __setEditionForTests(edition: AppEdition | null): void {
  editionOverride = edition;
}
