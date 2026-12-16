# Contributing to Discourse

Bug reports, ideas and pull requests are all welcome. For anything bigger than a small fix, open an issue first so we can
agree on the approach before you spend time on it.

## Set up

You need Windows 10 or 11 (64-bit) and [Node.js](https://nodejs.org) 26.

```bash
npm install
npm run dev
```

The first run asks to download the speech model (661 MB). Quit any installed copy of Discourse while you work, or both will
respond to the dictation key. Changes to the glow or settings reload by themselves; restart `npm run dev` after changing
anything in `src/main`.

The [README](README.md#how-its-built) says what each file does.

## Before you open a pull request

1. Run `npm run typecheck`.
2. Try it for real: hold the key, talk, and check the text arrives in another app.
3. If you changed the glow, look at it over a dark window and a white one.
4. If you added a dependency that ships in the app, add it to [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) with its
   licence text. GPL and AGPL code can't be included, because it conflicts with this project's licence.

Keep each pull request to one change. GitHub builds an installer for every pull request, so reviewers can try it.

## Things to preserve

- **Audio stays on the PC.** It is never saved or sent anywhere, and the microphone is only open while the key is held.
- **No analytics.** The only network request is the model download.
- **The glow never takes focus or blocks clicks.**

## Licence

By contributing, you agree that your work is released under the project's
[PolyForm Noncommercial License](LICENSE.md), and you confirm that you have the right to contribute it.

## Making a release (maintainers)

```bash
npm version minor   # or patch, or major: updates package.json, commits and tags
git push --follow-tags
```

The tag starts the Release workflow, which builds the installer and publishes it with checksums and generated notes.
