import { version } from '../../package.json';

/**
 * The version label: the version in package.json, followed by the build label
 * when there is one. CI sets VITE_VERSION_SUFFIX (for example `-dev+1a2b3c4`)
 * for builds that are not releases; a release build has none, so it shows the
 * plain version. android/app/build.gradle builds `versionName` the same way.
 */
export function versionLabel(base: string, suffix: string | undefined): string {
  return base + (suffix ?? '');
}

/** The app version shown in the menu and in Settings. */
export const APP_VERSION: string = versionLabel(
  version,
  import.meta.env.VITE_VERSION_SUFFIX as string | undefined,
);
