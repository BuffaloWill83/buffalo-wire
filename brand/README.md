# Buffalo Studios brand assets

Put the animated logo here, or in `%APPDATA%\Buffalo Wire\brand` (no rebuild needed there).

| File name | Where it shows |
| --- | --- |
| `splash.*` | Startup screen (plays once, up to 4 seconds) |
| `logo.*` | Title bar (small, loops) and Settings > About (large). Also used for the splash if there is no `splash.*` |

Supported formats: `.mp4` / `.webm` video (plays muted), `.gif`, `.apng`, `.webp`, `.png`, `.svg` (animated SVGs work), and `.json` (Lottie).

If nothing is here, the built-in Buffalo Wire "W" logo is used, with a short draw-on animation at startup.
Keep the title-bar version small (a square, under 1 MB). Transparent backgrounds look best on the glass theme.
