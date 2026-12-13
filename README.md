# FixProof

FixProof verifies a fix for one JavaScript function. Paste the function and describe the bug, approve a test, and run it. If the assertion fails, compare the original and candidate fix side by side and rerun the same approved test.

## Run locally

With Node.js 24 or later, run `npm start` and open [FixProof](http://127.0.0.1:3000). There are no packages to install or API keys to configure. Run `npm test` for the browser tests. They use Chrome, Edge, or Chromium. Set `CHROME_PATH` for a custom browser location.

## Deploy to GitHub Pages

1. Open the repository's **Settings → Pages**. GitHub Free requires a public repository for Pages.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Select **main** and **/(root)**, then click **Save**.
4. When the deployment finishes, return to **Settings → Pages** and click **Visit site**.

`.nojekyll` tells Pages to serve the static files directly. `server.js` only serves files during local development. The browser creates the opaque-origin sandbox, applies the network-blocking Content Security Policy, and enforces the worker timeout. The browser tests serve the app under `/fixproof/` without `server.js` or security headers to verify those protections on a Pages-style path.

## Demos

- **Negative parity** checks that `isEven(-2)` returns `true`.
- **Off-by-one sum** checks that `sum([2, 3])` returns `5`.

Both demos supply a test and a fix. Approve the test to see it fail, then run it against the proposed fix to see it pass.

## Limitations

The demos are scripted. For custom code, supply the test arguments and expected return value as JSON, then paste a candidate fix. FixProof checks a single return-value assertion. Code runs in a fresh isolated Web Worker with network access blocked and a 1.5-second timeout. Execution errors and timeouts stop the verification flow.
