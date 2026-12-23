# Fonts

Both are under the SIL Open Font License 1.1, see the files `*-OFL.txt`. They come from Google Fonts.

- `newsreader-italic.woff2`, `newsreader-italic-ext.woff2`: Newsreader Italic v26, variable (wght)
- `instrument-sans.woff2`: Instrument Sans v4, variable (wght)
- `newsreader-text*.woff2`, `newsreader-display*.woff2`: Newsreader for the Opening Stories, from the npm package `@fontsource-variable/newsreader` 5.3.1. Fixed with `fonttools varLib.instancer` to wght=400 and opsz=18 (text) or opsz=72 (display)

Reduced with `pyftsubset <file> --unicodes=… --layout-features='*' --flavor=woff2`:

- Main files: `U+0020-007E,U+00A0-00FF,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2026,U+2212,U+2191,U+2193`
- `-ext`: `U+0100-017F`, for names such as Kostić
- Opening Stories: `U+0020-007E,U+00A0-00FF,U+02BC,U+2013,U+2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2032,U+2033,U+2212`
- Opening Stories, `-ext`: `U+0100-017F,U+0218-021B,U+1E00-1EFF,U+2020`
