# Contributing

**English** · [Norsk](docs/nb/CONTRIBUTING.md)

Bug reports, suggestions and code are welcome. You can write in English or Norwegian. Everyone who takes part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Reporting errors and suggesting changes

1. Look in [Troubleshooting](docs/troubleshooting.md), and search the [existing issues](https://github.com/sstraume97/Zotero-Translator-Generator/issues?q=is%3Aissue).
2. Choose the form that fits under [New issue](https://github.com/sstraume97/Zotero-Translator-Generator/issues/new/choose):
   - **Bug report:** something in the extension does not work.
   - **Website or translator problem:** a page cannot be set up, or an existing translator is not read correctly.
   - **Feature request:** something new.

Report security problems [privately](SECURITY.md). Errors in translators that come with Zotero belong in [zotero/translators](https://github.com/zotero/translators/issues).

## Changing the code

For larger changes, open an issue first, so that we agree on the solution before you spend time on it.

You need [Node.js](https://nodejs.org/) 22.12 or newer.

```bash
git clone https://github.com/<your username>/Zotero-Translator-Generator.git
cd Zotero-Translator-Generator
npm install
npm run dev
```

The [developer guide](docs/development.md) describes how the extension is built, and has [recipes](docs/development.md#13-recipes-for-common-changes) for common changes, such as a new clean-up or a new source.

Before you open a pull request:

- Run the type check and the tests:

  ```bash
  npm run compile && npm test
  ```

- Try the change in a browser. If it affects the preview or the tests, use Edge or Chrome, because Zotero's engine does not run in Firefox.
- Add tests for new or changed behaviour. If you change the generated code, `evaluate.ts` and `importer.ts` must follow, and the files in `examples/` must be made anew.
- Put texts for users in `src/lib/i18n.ts`, in both English and Norwegian. If you don't know Norwegian, write the English text in both places and say so in the pull request.
- Update the documentation in `docs/`, and in `docs/nb/` if you can.
- Add the change under *Unreleased* in `CHANGELOG.md`.
- New source files start with the licence notice the other files have.

Keep each pull request to one thing. CI runs the type check, the tests, the builds and zotero/translators' lint on the examples.

## Licence

The project is licensed under [AGPL-3.0-or-later](LICENSE), and contributions are accepted under the same licence. You keep the copyright to what you write. Only submit code you have the right to submit, and say so if you used AI tools for substantial parts.
