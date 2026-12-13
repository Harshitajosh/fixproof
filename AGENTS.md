# FixProof contributor instructions

- Follow the current step requested by the user. Step 1 is planning and contributor instructions only.
- Keep the workflow in order. Accept one JavaScript function and a bug description, propose the reported case and edge cases, wait for approval, show the failing reported assertion, propose a fix, and rerun the approved suite.
- Treat the approved test suite as immutable for the proof. An edit invalidates approval and requires a new baseline run. A timeout, syntax error, or runner error does not establish a failing assertion. Every approved case must pass on the fix before a proof can be downloaded.
- Treat pasted and AI-generated JavaScript as untrusted. Run it in a fresh isolated Web Worker per attempt. Deny access to app origin data, credentials, and network requests. Enforce the deadline outside the execution worker and terminate it on completion or timeout. Keep API credentials outside the runner.
- Keep all bundled examples usable without an API key. Route them through the same approval and runner logic as custom cases.
- Before marking the feature complete, verify all demos end to end, verify an infinite loop is terminated, and verify a reported case that already passes cannot advance to the fix stage.
