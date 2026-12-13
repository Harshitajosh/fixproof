import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const projectPath = '/fixproof/';
const staticFiles = new Map([
  ['', ['index.html', 'text/html']],
  ['style.css', ['style.css', 'text/css']],
  ...['app.js', 'runner.js', 'demos.js'].map(file => [file, [file, 'text/javascript']]),
]);

const browserPath = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/google-chrome',
].find(path => path && existsSync(path));

async function until(check) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const value = await check();
    if (value) return value;
    await delay(50);
  }
  throw new Error('Timed out waiting for the browser');
}

test('Static FixProof under the GitHub Pages project path', { timeout: 45000 }, async t => {
  assert.ok(browserPath, 'Set CHROME_PATH to run the browser tests');
  let probeRequests = 0;
  const server = createServer(async (request, response) => {
    if (!request.url.startsWith(projectPath)) return response.writeHead(404).end();
    const path = request.url.slice(projectPath.length);
    if (path === 'network-probe.js') {
      probeRequests += 1;
      return response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }).end('// probe');
    }
    const file = staticFiles.get(path);
    if (!file) return response.writeHead(404).end();
    const body = await readFile(new URL(`../${file[0]}`, import.meta.url));
    response.writeHead(200, { 'Content-Type': file[1] }).end(body);
  });
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}${projectPath}`;
  const profile = await mkdtemp(join(tmpdir(), 'fixproof-'));
  const browser = spawn(browserPath, ['--headless', '--no-first-run', '--disable-background-networking',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, url], { stdio: 'ignore', windowsHide: true });
  const exited = once(browser, 'exit');
  t.after(async () => {
    if (browser.exitCode === null) browser.kill();
    await exited;
    await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
  });

  const portFile = join(profile, 'DevToolsActivePort');
  const port = await until(async () => {
    if (browser.exitCode !== null) throw new Error(`Browser exited with code ${browser.exitCode}`);
    const contents = await readFile(portFile, 'utf8').catch(() => '');
    return contents.split('\n')[0].trim();
  });
  const target = await until(async () => {
    const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    return tabs.find(tab => tab.type === 'page' && tab.url === url);
  });
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  t.after(() => socket.close());
  await once(socket, 'open');
  let nextId = 0;
  function command(method, params = {}) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      function receive({ data }) {
        const message = JSON.parse(data);
        if (message.id !== id) return;
        socket.removeEventListener('message', receive);
        const exception = message.result?.exceptionDetails;
        const failure = message.error?.message ?? exception?.exception?.description ?? exception?.text;
        if (failure) reject(new Error(failure));
        else resolve(message.result);
      }
      socket.addEventListener('message', receive);
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const response = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return response.result.value;
  }
  const status = id => evaluate(`document.getElementById('${id}').dataset.status`);
  const panelHidden = () => evaluate('document.getElementById("fix-panel").hidden');
  await until(() => evaluate('document.querySelectorAll("#demos button").length === 3'));

  await t.test('loads the stylesheet from the project path', async () => {
    assert.equal(await evaluate('Boolean(document.querySelector(\'link[rel="stylesheet"]\').sheet)'), true);
  });

  for (const [index, expected] of [true, 5, 10].entries()) {
    await t.test(`demo ${index + 1} fails before the fix and passes after`, async () => {
      await evaluate(`document.querySelectorAll('#demos button')[${index}].click()`);
      assert.equal(await panelHidden(), true);
      assert.equal(await evaluate('document.querySelector("#baseline").textContent'), '');
      await evaluate('document.querySelector("#approve").click()');
      await until(async () => (await status('baseline')) === 'fail');
      assert.equal(await panelHidden(), false);
      assert.equal(await evaluate('document.querySelector("#before").value === document.querySelector("#code").value'), true);
      assert.equal(await evaluate('document.querySelector("#before").value !== document.querySelector("#after").value'), true);
      assert.equal(await evaluate('Boolean(document.querySelector("#diff .removed") && document.querySelector("#diff .added"))'), true);
      await evaluate('document.querySelector("#verify").click()');
      await until(async () => (await status('verification')) === 'pass');
      assert.equal(await evaluate('document.querySelector("#verification").textContent'), '3 of 3 tests passed.');
      assert.match(await evaluate('document.querySelector("#verification-cases li").textContent'), new RegExp(`received ${expected}`));
    });
  }

  await t.test('the comparison stacks on mobile and keeps long diff lines inside their panel', async () => {
    await command('Emulation.setDeviceMetricsOverride', { width: 375, height: 800, deviceScaleFactor: 2, mobile: true });
    try {
      const layout = await evaluate(`(() => {
        const before = document.querySelector('#before');
        const after = document.querySelector('#after');
        const original = after.value;
        after.value += '\\n// <img src=x> ' + 'long'.repeat(100);
        after.dispatchEvent(new Event('input'));
        const diff = document.querySelector('.diff pre');
        const result = {
          stacked: after.getBoundingClientRect().top > before.getBoundingClientRect().bottom,
          pageFits: document.documentElement.scrollWidth <= 375,
          diffScrolls: diff.scrollWidth > diff.clientWidth,
          literalCode: diff.textContent.includes('<img src=x>') && !diff.querySelector('img'),
        };
        after.value = original;
        after.dispatchEvent(new Event('input'));
        return result;
      })()`);
      assert.deepEqual(layout, { stacked: true, pageFits: true, diffScrolls: true, literalCode: true });
    } finally {
      await command('Emulation.clearDeviceMetricsOverride');
    }
  });

  await t.test('test edits invalidate approval and a passing reported case cannot advance', async () => {
    await evaluate(`(() => {
      const field = document.querySelector('#tests');
      const cases = JSON.parse(field.value);
      cases[0].expected = 12;
      cases[1].expected = 99;
      field.value = JSON.stringify(cases);
      field.dispatchEvent(new Event('input'));
    })()`);
    assert.equal(await panelHidden(), true);
    assert.equal(await evaluate('document.getElementById("download").hidden'), true);
    await evaluate('document.querySelector("#approve").click()');
    await until(async () => (await status('baseline')) === 'fail');
    assert.equal(await evaluate('document.querySelector("#baseline-cases li").dataset.status'), 'pass');
    assert.equal(await panelHidden(), true);
  });

  await t.test('a custom fix must pass every approved case to export proof', async () => {
    const cases = [{ args: [4], expected: 5 }, { args: [0], expected: 1 }];
    await evaluate(`(() => {
      const fields = { code: 'x => x - 1', bug: 'Should increment', tests: ${JSON.stringify(JSON.stringify(cases))} };
      for (const [id, value] of Object.entries(fields)) {
        const field = document.getElementById(id);
        field.value = value;
        field.dispatchEvent(new Event('input'));
      }
      document.getElementById('approve').click();
    })()`);
    await until(async () => (await status('baseline')) === 'fail');
    assert.equal(await evaluate('document.getElementById("after").value'), '');
    await evaluate(`document.getElementById('after').value = '() => 5';
      document.getElementById('verify').click()`);
    await until(async () => (await status('verification')) === 'fail');
    assert.equal(await evaluate('document.querySelector("#verification").textContent'), '1 of 2 tests passed.');
    assert.equal(await evaluate('document.getElementById("download").hidden'), true);
    await evaluate(`document.getElementById('after').value = 'x => x + 1;';
      document.getElementById('verify').click()`);
    await until(async () => (await status('verification')) === 'pass');

    const exported = await evaluate(`(async () => {
      const click = HTMLAnchorElement.prototype.click;
      try {
        let anchor;
        HTMLAnchorElement.prototype.click = function () { anchor = this; };
        document.getElementById('download').click();
        const response = await fetch(anchor.href);
        return { filename: anchor.download, type: response.headers.get('Content-Type'), proof: await response.json() };
      } finally {
        HTMLAnchorElement.prototype.click = click;
      }
    })()`);
    assert.equal(exported.filename, 'fixproof-report.json');
    assert.equal(exported.type, 'application/json');
    const { proof } = exported;
    assert.equal(new Date(proof.verifiedAt).toISOString(), proof.verifiedAt);
    assert.equal(proof.bug, 'Should increment');
    assert.equal(proof.before, 'x => x - 1');
    assert.equal(proof.after, 'x => x + 1;');
    assert.deepEqual(JSON.parse(proof.approvedTestsJson), cases);
    assert.deepEqual(proof.tests.map(({ args, expected }) => ({ args, expected })), cases);
    assert.deepEqual(proof.tests.map(entry => entry.before), [
      { status: 'fail', actualDisplay: '3' }, { status: 'fail', actualDisplay: '-1' },
    ]);
    assert.deepEqual(proof.tests.map(entry => entry.after), [
      { status: 'pass', actualDisplay: '5' }, { status: 'pass', actualDisplay: '1' },
    ]);

    await evaluate(`document.getElementById('after').dispatchEvent(new Event('input'))`);
    assert.equal(await evaluate('document.getElementById("download").hidden'), true);
  });

  async function run(code, expected, timeout = 1500) {
    return evaluate(`import('./runner.js').then(({ runTest }) =>
      runTest(${JSON.stringify(code)}, { args: [], expected: ${JSON.stringify(expected)} }, ${timeout}))`);
  }

  await t.test('syntax errors and infinite loops get separate results', async () => {
    assert.equal((await run('function broken(', 0)).status, 'error');
    assert.equal((await run('() => { while (true) {} }', 0, 250)).status, 'timeout');
    assert.equal(await evaluate('document.querySelectorAll("iframe").length'), 0);
    assert.equal((await run('() => 0', 0)).status, 'pass');
  });

  await t.test('worker cannot access app storage or network', async () => {
    const probe = `${url}network-probe.js`;
    assert.equal(await evaluate(`fetch(${JSON.stringify(probe)}).then(response => response.ok)`), true);
    assert.equal(probeRequests, 1);
    const code = `async () => {
      const blocked = [];
      for (const attempt of [
        () => indexedDB.open('fixproof'),
        () => fetch(${JSON.stringify(probe)}, { mode: 'no-cors' }),
        () => importScripts(${JSON.stringify(probe)}),
      ]) {
        try { await attempt(); blocked.push(false); } catch { blocked.push(true); }
      }
      return [self.origin, typeof localStorage, ...blocked];
    }`;
    assert.deepEqual(await run(code, ['null', 'undefined', true, true, true]), {
      status: 'pass', actual: ['null', 'undefined', true, true, true],
    });
    assert.equal(probeRequests, 1, 'neither worker request reached the server');
  });

  await t.test('worker global messages cannot forge a test result', async () => {
    assert.deepEqual(await run("() => { postMessage({ status: 'returned', value: 5 }); return 6; }", 5),
      { status: 'fail', actual: 6 });
  });
});
