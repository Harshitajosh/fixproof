import { demos } from './demos.js';
import { runTest } from './runner.js';

const $ = id => document.getElementById(id);
const [code, bug, args, expected, approve, baseline, after, verify, verification] =
  ['code', 'bug', 'args', 'expected', 'approve', 'baseline', 'after', 'verify', 'verification'].map($);
let activeDemo;
let approval;
let revision = 0;

function display(value) {
  if (Object.is(value, -0)) return '-0';
  if (typeof value === 'number') return String(value);
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return '[value cannot be displayed as JSON]';
  }
}

function showResult(element, result, expectedValue) {
  element.dataset.status = result.status;
  const messages = {
    pass: 'Passed',
    fail: 'Failed',
    error: 'Execution error. Check that the code is a single function that can return a value.',
    timeout: 'Timed out. The worker was stopped.',
  };
  element.textContent = ['pass', 'fail'].includes(result.status)
    ? `${messages[result.status]}. Expected ${display(expectedValue)}, received ${display(result.actual)}.`
    : messages[result.status];
}

function invalidate() {
  revision += 1;
  approval = undefined;
  approve.disabled = false;
  verify.disabled = false;
  baseline.textContent = '';
  verification.textContent = '';
  $('fix-panel').hidden = true;
}

for (const input of [code, bug, args, expected]) input.addEventListener('input', invalidate);

for (const demo of demos) {
  const button = document.createElement('button');
  button.textContent = demo.name;
  button.addEventListener('click', () => {
    invalidate();
    activeDemo = demo;
    code.value = demo.code;
    bug.value = demo.bug;
    args.value = JSON.stringify(demo.args);
    expected.value = JSON.stringify(demo.expected);
  });
  $('demos').append(button);
}

approve.addEventListener('click', async () => {
  invalidate();
  let test;
  try {
    test = { args: JSON.parse(args.value), expected: JSON.parse(expected.value) };
    if (!Array.isArray(test.args)) throw new Error();
  } catch {
    baseline.dataset.status = 'error';
    baseline.textContent = 'Enter a JSON array for arguments and a JSON value for the expected result.';
    return;
  }
  const original = code.value;
  const run = revision;
  approve.disabled = true;
  baseline.dataset.status = 'running';
  baseline.textContent = 'Running the original function…';
  const result = await runTest(original, test);
  if (run !== revision) return;
  approve.disabled = false;
  showResult(baseline, result, test.expected);
  if (result.status !== 'fail') return;

  approval = test;
  $('before').value = original;
  const demoFix = original.trim() === activeDemo?.code ? activeDemo.fix : '';
  after.value = demoFix;
  $('fix-hint').textContent = demoFix ? 'Proposed demo fix' : 'Paste a candidate fix to verify it.';
  $('fix-panel').hidden = false;
});

let verificationRevision = 0;
after.addEventListener('input', () => {
  verificationRevision += 1;
  verification.textContent = '';
  verify.disabled = false;
});

verify.addEventListener('click', async () => {
  const test = approval;
  if (!test) return;
  const run = verificationRevision;
  verify.disabled = true;
  verification.dataset.status = 'running';
  verification.textContent = 'Running the approved test on the fix…';
  const result = await runTest(after.value, test);
  if (approval !== test || run !== verificationRevision) return;
  verify.disabled = false;
  showResult(verification, result, test.expected);
});
