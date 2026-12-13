import { demos } from './demos.js';
import { runTest } from './runner.js';

const $ = id => document.getElementById(id);
const [code, bug, tests, approve, baseline, after, verify, verification, download] =
  ['code', 'bug', 'tests', 'approve', 'baseline', 'after', 'verify', 'verification', 'download'].map($);
let activeDemo;
let approval;
let report;
let revision = 0;
let verificationRevision = 0;

function display(value) {
  if (Object.is(value, -0)) return '-0';
  if (typeof value === 'number') return String(value);
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return '[value cannot be displayed as JSON]';
  }
}

function caseName(index) {
  return index === 0 ? 'Reported case' : `Edge case ${index}`;
}

function showDiff(original, candidate) {
  const before = original ? original.split('\n') : [];
  const afterLines = candidate ? candidate.split('\n') : [];
  const diff = document.createDocumentFragment();
  function append(text, kind = 'context') {
    const line = document.createElement('span');
    line.className = `diff-line ${kind}`;
    const marker = { context: ' ', removed: '−', added: '+' }[kind];
    line.textContent = `${marker}  ${text}\n`;
    diff.append(line);
  }

  let start = 0;
  let endBefore = before.length;
  let endAfter = afterLines.length;
  while (start < endBefore && start < endAfter && before[start] === afterLines[start]) {
    append(before[start++]);
  }
  while (endBefore > start && endAfter > start && before[endBefore - 1] === afterLines[endAfter - 1]) {
    endBefore -= 1;
    endAfter -= 1;
  }

  const rows = endBefore - start;
  const columns = endAfter - start;
  // Bound the line-matching work for large pasted functions.
  if (rows && columns && rows * columns <= 100000) {
    const common = Array.from({ length: rows + 1 }, () => new Uint32Array(columns + 1));
    for (let i = rows - 1; i >= 0; i -= 1) {
      for (let j = columns - 1; j >= 0; j -= 1) {
        common[i][j] = before[start + i] === afterLines[start + j]
          ? 1 + common[i + 1][j + 1]
          : Math.max(common[i + 1][j], common[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < rows || j < columns) {
      if (i < rows && j < columns && before[start + i] === afterLines[start + j]) {
        append(before[start + i++]);
        j += 1;
      } else if (i < rows && (j === columns || common[i + 1][j] >= common[i][j + 1])) {
        append(before[start + i++], 'removed');
      } else {
        append(afterLines[start + j++], 'added');
      }
    }
  } else {
    before.slice(start, endBefore).forEach(line => append(line, 'removed'));
    afterLines.slice(start, endAfter).forEach(line => append(line, 'added'));
  }
  before.slice(endBefore).forEach(line => append(line));
  $('diff').replaceChildren(diff);
}

async function runSuite(source, cases, isCurrent) {
  const results = [];
  for (const test of cases) {
    const { status, actual } = await runTest(source, test);
    if (!isCurrent()) return;
    results.push(status === 'pass' || status === 'fail' ? { status, actualDisplay: display(actual) } : { status });
  }
  return results;
}

function showResults(element, cases, results) {
  const passed = results.filter(result => result.status === 'pass').length;
  element.dataset.status = results.find(({ status }) => status !== 'pass')?.status ?? 'pass';
  element.textContent = `${passed} of ${cases.length} tests passed.`;
  const list = $(`${element.id}-cases`);
  list.replaceChildren();
  results.forEach(({ status, actualDisplay }, index) => {
    const item = document.createElement('li');
    item.dataset.status = status;
    const messages = {
      pass: `Passed. Expected ${display(cases[index].expected)}, received ${actualDisplay}.`,
      fail: `Failed. Expected ${display(cases[index].expected)}, received ${actualDisplay}.`,
      error: 'Execution error.',
      timeout: 'Timed out. The worker was stopped.',
    };
    item.textContent = `${caseName(index)} (${display(cases[index].args)}) — ${messages[status]}`;
    list.append(item);
  });
  list.hidden = false;
}

function clearResults(element) {
  element.textContent = '';
  delete element.dataset.status;
  $(`${element.id}-cases`).hidden = true;
  $(`${element.id}-cases`).replaceChildren();
}

function invalidateVerification() {
  verificationRevision += 1;
  report = undefined;
  verify.disabled = false;
  download.hidden = true;
  clearResults(verification);
}

function invalidate() {
  revision += 1;
  approval = undefined;
  approve.disabled = false;
  clearResults(baseline);
  invalidateVerification();
  $('fix-panel').hidden = true;
}

for (const input of [code, bug, tests]) input.addEventListener('input', invalidate);
after.addEventListener('input', () => {
  invalidateVerification();
  showDiff($('before').value, after.value);
});

for (const demo of demos) {
  const button = document.createElement('button');
  button.textContent = demo.name;
  button.addEventListener('click', () => {
    invalidate();
    activeDemo = demo;
    code.value = demo.code;
    bug.value = demo.bug;
    tests.value = `[\n${demo.tests.map(test => `  ${JSON.stringify(test)}`).join(',\n')}\n]`;
  });
  $('demos').append(button);
}

approve.addEventListener('click', async () => {
  invalidate();
  const testsJson = tests.value;
  let cases;
  try {
    cases = JSON.parse(testsJson);
    if (!Array.isArray(cases) || cases.length < 2 ||
      !cases.every(test => Array.isArray(test?.args) && Object.hasOwn(test, 'expected'))) throw new Error();
  } catch {
    baseline.dataset.status = 'error';
    baseline.textContent = 'Enter at least two JSON test cases, each with an args array and an expected value.';
    return;
  }

  const original = code.value;
  const description = bug.value;
  const run = revision;
  approve.disabled = true;
  baseline.dataset.status = 'running';
  baseline.textContent = 'Running approved tests on the original function…';
  const results = await runSuite(original, cases, () => run === revision);
  if (!results || run !== revision) return;
  approve.disabled = false;
  showResults(baseline, cases, results);
  if (results[0].status !== 'fail') {
    baseline.textContent += ' The reported case must fail its assertion to verify a fix.';
    return;
  }

  approval = { cases, original, description, results, testsJson };
  $('before').value = original;
  const demoFix = original.trim() === activeDemo?.code ? activeDemo.fix : '';
  after.value = demoFix;
  showDiff(original, demoFix);
  $('fix-hint').textContent = demoFix ? 'Proposed demo fix' : 'Paste a candidate fix to verify it.';
  $('fix-panel').hidden = false;
});

verify.addEventListener('click', async () => {
  const approved = approval;
  if (!approved) return;
  invalidateVerification();
  const run = verificationRevision;
  const candidate = after.value;
  const isCurrent = () => approval === approved && run === verificationRevision;
  verify.disabled = true;
  verification.dataset.status = 'running';
  verification.textContent = 'Running the approved tests on the fix…';
  const results = await runSuite(candidate, approved.cases, isCurrent);
  if (!results || !isCurrent()) return;
  verify.disabled = false;
  showResults(verification, approved.cases, results);
  if (!results.every(result => result.status === 'pass')) return;

  report = {
    verifiedAt: new Date().toISOString(),
    bug: approved.description,
    before: approved.original,
    after: candidate,
    approvedTestsJson: approved.testsJson,
    tests: approved.cases.map(({ args, expected }, index) => ({
      name: caseName(index), args, expected,
      before: approved.results[index], after: results[index],
    })),
  };
  download.hidden = false;
});

download.addEventListener('click', () => {
  if (!report) return;
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'fixproof-report.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
