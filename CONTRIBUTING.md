# Contributing

Thank you for looking around. Mistakes, ideas and corrections are welcome.

**Something is wrong or missing?** [Open an issue](https://github.com/eliasraess-star/arcline/issues/new/choose). The link of the position helps a lot: open _Share_ and choose _Link_.

**You want to change something yourself?** For anything larger than a small fix, please open an issue first, so nobody works for nothing.

```bash
npm ci
npx playwright install chromium   # once, for the browser tests
npm run build
npm start                         # http://localhost:8080/arcline/
```

Before you send a pull request:

```bash
npm run format
npm run lint
npm test
```

- [docs/architecture.md](docs/architecture.md) shows where things are.
- A fact in `content/stories/` needs a source, a photograph also its licence. `test/stories.test.js` checks that they are there, not that they are true.
- Comments say why, not what. Names are English words, not abbreviations.
- Files in `data/` and `src/board/slim.js` are generated. Change the script in `tools/`, not the file.
- A new dependency needs a good reason.

With your contribution you agree that it is published under the [GPL-3.0-or-later](LICENSE).
