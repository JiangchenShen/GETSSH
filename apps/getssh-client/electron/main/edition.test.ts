import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAppEdition, isFusionEdition, isLiteEdition } from './edition';

const saved = process.env.GETSSH_EDITION;

afterEach(() => {
  if (saved === undefined) delete process.env.GETSSH_EDITION;
  else process.env.GETSSH_EDITION = saved;
  vi.resetModules();
});

describe('main-process edition resolution', () => {
  it('defaults to fusion when GETSSH_EDITION is unset', () => {
    delete process.env.GETSSH_EDITION;
    expect(getAppEdition()).toBe('fusion');
    expect(isFusionEdition()).toBe(true);
    expect(isLiteEdition()).toBe(false);
  });

  it('switches to lite when GETSSH_EDITION=lite', () => {
    process.env.GETSSH_EDITION = 'lite';
    expect(getAppEdition()).toBe('lite');
    expect(isLiteEdition()).toBe(true);
    expect(isFusionEdition()).toBe(false);
  });

  it('treats unknown edition values as fusion', () => {
    process.env.GETSSH_EDITION = 'enterprise';
    expect(getAppEdition()).toBe('fusion');
    expect(isFusionEdition()).toBe(true);
  });
});
