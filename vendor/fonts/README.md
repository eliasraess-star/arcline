# Schriften

Beide stehen unter der SIL Open Font License 1.1 (siehe die Dateien `*-OFL.txt`), Bezug über Google Fonts.

- `newsreader-italic.woff2`, `newsreader-italic-ext.woff2`: Newsreader Italic v26, variabel (wght)
- `instrument-sans.woff2`: Instrument Sans v4, variabel (wght)

Gekürzt mit `pyftsubset <datei> --unicodes=… --layout-features='*' --flavor=woff2`:

- Grundsatz: `U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2026,U+2212,U+2191,U+2193`
- `-ext`: `U+0100-017F` (für Namen wie Kostić)
