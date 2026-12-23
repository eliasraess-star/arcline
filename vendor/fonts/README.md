# Fonts

Both are under the SIL Open Font License 1.1, see the files `*-OFL.txt`. They come from Google Fonts.

- `newsreader-italic.woff2`, `newsreader-italic-ext.woff2`: Newsreader Italic v26, variable (wght)
- `instrument-sans.woff2`: Instrument Sans v4, variable (wght)

Reduced with `pyftsubset <file> --unicodes=… --layout-features='*' --flavor=woff2`:

- Main files: `U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2026,U+2212,U+2191,U+2193`
- `-ext`: `U+0100-017F`, for names such as Kostić
