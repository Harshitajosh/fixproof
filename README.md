# FixProof

FixProof verifies a fix for one JavaScript function. Paste the function and describe the bug, then approve the reported test case and edge cases together. If the reported assertion fails, compare the original and candidate fix side by side. Every approved test must pass on the candidate before you can download a JSON proof report with the code, tests, results, and UTC verification timestamp.

[Open the live FixProof app](https://harshitajosh.github.io/fixproof/).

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
- **Clamp upper bound** checks that `clamp(12, 0, 10)` returns `10`.

Each demo supplies a reported case, two edge cases, and a fix.

## Limitations

The demos are scripted. For custom code, supply a JSON array of cases with `args` and `expected`, starting with the reported case, and paste a candidate fix after the baseline. FixProof checks return values. Each case runs in a fresh isolated Web Worker with network access blocked and a 1.5-second timeout. Execution errors and timeouts cannot count as a passing case or establish the reported assertion failure.
