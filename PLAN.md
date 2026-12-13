# FixProof implementation plan

1. Build a single-page flow for one pasted JavaScript function and a bug description. Ask AI to propose a test with inputs and expected output, then show it for approval before running it.
2. Run each attempt in a fresh Web Worker with a host-enforced deadline. Put the worker behind a sandbox boundary that denies access to app data and network requests. Terminate the worker on completion or timeout, and show assertion failures, execution errors, and timeouts separately.
3. Request a fix only after the approved test fails its assertion. Show the proposed change and run the exact approved test against the patched function. Report success only if that run passes.
4. Bundle two key-free demos with scripted test and fix proposals that use the same approval and execution flow. Use `isEven(-2)` expecting `true` for a function that incorrectly rejects negative numbers, and `sum([2, 3])` expecting `5` for a function that starts its accumulator at `1`. Verify both fail before the fix and pass afterward, and verify that an infinite loop times out.
