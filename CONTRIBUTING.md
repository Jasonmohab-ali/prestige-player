# Contributing

Thanks for helping. For a bug, open an issue with the browser, the video service and what you expected. For a larger change, open an issue first so we can agree on the direction.

## Set up

You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

Before you open a pull request, run:

```bash
npm run typecheck
npm test
npm run build
```

If you change playback, also run `npm run test:browser`; for the Worker or the admin, `npm run test:worker`. Both play real videos, so they need internet. YouTube sometimes refuses automated browsers; the test retries.

## Where things are

| Folder | Contains |
| --- | --- |
| `src/core` | The player without a user interface: sources, state, captions, analytics |
| `src/react` | The interface and all texts (`labels.ts`) |
| `src/native` | The version for iOS and Android apps. Check it with `npm install` in `examples/expo` and `npm run typecheck:app`; the Apps workflow plays it on an emulator and a simulator |
| `src/standalone` | The version for plain HTML |
| `server` | The Cloudflare Worker |
| `admin` | The admin |
| `migrations` | Database changes. Never edit an existing one; add a new file |

## Agreements

- TypeScript in strict mode, without `any`.
- Everything works with a keyboard and a screen reader.
- New texts for viewers go in `src/react/labels.ts`, in every language there.
- Only use code you wrote yourself or that has a compatible license. Do not copy from other video players.
- Do not claim more for the copy lock than it does.

## New version

Raise `version` in `package.json` and describe the changes under the same number in `CHANGELOG.md`. Once that is on `main`, GitHub makes the release with the files for websites without React.

By contributing you agree that your work is published under the [MIT License](LICENSE).
