# Contributing

```bash
npm install
npx playwright install chromium   # once, for the browser tests
npm start                         # http://localhost:4180
npm test                          # following and counting people, saved days
npm run test:browser              # the page, on a computer and a phone profile
```

Good first contributions:

- **A language.** Copy the `en` block in [`docs/words.js`](docs/words.js), translate it, and add a button in `docs/index.html`.
- **A miscount.** Describe the door and the camera's position. A few lines in [`test/counter.test.js`](test/counter.test.js) that show the same movement are even better. Please don't send videos of real people.

What doorcount stays out of: recognising or remembering faces, recording, accounts, and sending anything anywhere.
