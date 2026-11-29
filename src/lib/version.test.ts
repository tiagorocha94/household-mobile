import { describe, expect, it } from 'vitest';
import gradle from '../../android/app/build.gradle?raw';
import { version } from '../../package.json';
import { APP_VERSION, versionLabel } from './version.ts';

describe('version label', () => {
  it('is the plain version for a release and carries the build label otherwise', () => {
    expect(versionLabel('0.2.0', undefined)).toBe('0.2.0');
    expect(versionLabel('0.2.0', '')).toBe('0.2.0');
    expect(versionLabel('0.2.0', '-dev+1a2b3c4')).toBe('0.2.0-dev+1a2b3c4');
  });
});

describe('package.json version', () => {
  it('is a plain semantic version, the source of every other version', () => {
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(APP_VERSION.startsWith(version)).toBe(true);
  });
});

describe('the Android versionName', () => {
  it('is read from package.json with the same build label, never written by hand', () => {
    expect(gradle).toMatch(/package\.json/);
    expect(gradle).toMatch(/VITE_VERSION_SUFFIX/);
    expect(gradle).toMatch(/versionName\s+packageVersion\s*\+\s*versionSuffix/);
    expect(gradle).not.toMatch(/versionName\s+"/);
  });
});
