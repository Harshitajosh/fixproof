# FixProof contributor instructions

- Follow the current step requested by the user. Step 1 is planning and contributor instructions only.
- Keep the workflow in order. Accept one JavaScript function and a bug description, propose a test, wait for approval, show the failing assertion, propose a fix, and rerun the approved test.
- Treat the approved inputs, assertion, and expected value as immutable for the proof. An edit invalidates approval and requires a new baseline run. A timeout, syntax error, or runner error does not establish a failing assertion.
- Treat pasted and AI-generated JavaScript as untrusted. Run it in a fresh isolated Web Worker per attempt. Deny access to app origin data, credentials, and network requests. Enforce the deadline outside the execution worker and terminate it on completion or timeout. Keep API credentials outside the runner.
- Keep both bundled examples usable without an API key. Route them through the same approval and runner logic as live proposals.
- Before marking the feature complete, verify both demos end to end, verify an infinite loop is terminated, and verify a test that already passes cannot advance to the fix stage.
