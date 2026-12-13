# FixProof

FixProof verifies a fix for one JavaScript function. Paste the function and describe the bug, approve a test, and run it. If the assertion fails, compare the original and candidate fix side by side and rerun the same approved test.

## Run locally

With Node.js 24 or later, run `npm start` and open [FixProof](http://127.0.0.1:3000). There are no packages to install or API keys to configure. Run `npm test` for the browser tests. They use Chrome, Edge, or Chromium. Set `CHROME_PATH` for a custom browser location.

## Demos

- **Negative parity** checks that `isEven(-2)` returns `true`.
- **Off-by-one sum** checks that `sum([2, 3])` returns `5`.

Both demos supply a test and a fix. Approve the test to see it fail, then run it against the proposed fix to see it pass.

## Limitations

The demos are scripted. For custom code, supply the test arguments and expected return value as JSON, then paste a candidate fix. FixProof checks a single return-value assertion. Code runs in a fresh isolated Web Worker with network access blocked and a 1.5-second timeout. Execution errors and timeouts stop the verification flow.
