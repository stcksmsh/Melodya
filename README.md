# Melodya

A free, open-source practice app for piano, and later other instruments. Load a score, play it on
a MIDI keyboard, and see every note graded as you go.

Melodya is local-first: it runs in the browser, works offline, and needs no account. It will stay
free, with no paid tier.

**Status:** early development. Nothing is playable yet.

## Development

Requires Node 22 or newer.

```sh
npm install
npm run dev        # start the web app
npm test           # unit tests
npm run lint
npm run typecheck
npm run build      # production build in apps/web/dist
```

## Layout

- `packages/core`: score model, timeline, matching and scoring. Pure TypeScript, no DOM.
- `apps/web`: the React web app.

## Licence

Code is licensed under [AGPL-3.0-or-later](LICENSE).
