# Launcher icon

`icon.svg` is the master (a house drawn in a heavy white outline with three rising gold bars inside, on teal `#0f6b5c`,
with the lower-right half of the background in a darker teal `#0c5a4d`, split along the diagonal). The other SVGs are the parts `@capacitor/assets` reads.

- The **legacy** icons (`mipmap-*/ic_launcher*.png`, Android 7 and the round
  variant) were generated with:

  ```bash
  npx @capacitor/assets generate --android --assetPath assets/icon \
    --iconBackgroundColor '#0f6b5c' --iconBackgroundColorDark '#0f6b5c' \
    --splashBackgroundColor '#f3f5f7' --splashBackgroundColorDark '#101820'
  ```

  Splash backgrounds use the app's light and dark surfaces so the centered
  teal house icon stays distinct; the launcher icon background remains teal.

- The **adaptive** icon (Android 8 and later, what phones really show) is **not**
  taken from that tool. Its PNGs were too small and looked pixelated, so it is
  a hand-written vector, `android/app/src/main/res/drawable/ic_launcher_foreground.xml`,
  with the two-tone background as the vector `drawable/ic_launcher_background.xml`. It has the same shapes as
  `icon-foreground.svg`. The house is drawn on the same 108 dp canvas as the legacy icon, scaled to 72 % around the centre of the canvas so that it, strokes included, stays inside the centre 66 dp circle, the part every mask shows (the bottom corners were cut by round masks at full size). The same scale is in the SVGs here (`<g transform>`), so a new run of the generator keeps it; the legacy PNGs (Android 7 only) still have the old size until it is run again.

- The **themed** icon (Android 13 and later, when the person turns on themed icons)
  is the `<monochrome>` layer of the adaptive icon, `drawable/ic_launcher_monochrome.xml`:
  the same shapes as the foreground in one colour, because the system uses only the shape.

Running the generator again overwrites the adaptive files with PNG versions.
After running it, restore `mipmap-anydpi-v26/ic_launcher*.xml`,
`drawable/ic_launcher_foreground.xml`, `drawable/ic_launcher_monochrome.xml` and `values/ic_launcher_background.xml`
from git, and delete the generated `mipmap-*/ic_launcher_foreground.png` and
`ic_launcher_background.png`.
