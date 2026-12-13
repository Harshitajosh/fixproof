import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { createAppServer } from '../server.js';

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

test('FixProof in Chromium', { timeout: 45000 }, async t => {
  assert.ok(browserPath, 'Set CHROME_PATH to run the browser tests');
  const server = createAppServer();
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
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
    return tabs.find(tab => tab.type === 'page' && tab.url === `${url}/`);
  });
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  t.after(() => socket.close());
  await once(socket, 'open');
  let nextId = 0;
  function evaluate(expression) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      function receive({ data }) {
        const message = JSON.parse(data);
        if (message.id !== id) return;
        socket.removeEventListener('message', receive);
        const exception = message.result?.exceptionDetails;
        const failure = message.error?.message ?? exception?.exception?.description ?? exception?.text;
        if (failure) reject(new Error(failure));
        else resolve(message.result.result.value);
      }
      socket.addEventListener('message', receive);
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: {
        expression, awaitPromise: true, returnByValue: true,
      } }));
    });
  }
  const status = id => evaluate(`document.getElementById('${id}').dataset.status`);
  const panelHidden = () => evaluate('document.getElementById("fix-panel").hidden');
  await until(() => evaluate('document.querySelectorAll("#demos button").length === 2'));

  for (const [index, expected] of [true, 5].entries()) {
    await t.test(`demo ${index + 1} fails before the fix and passes after`, async () => {
      await evaluate(`document.querySelectorAll('#demos button')[${index}].click()`);
      assert.equal(await panelHidden(), true);
      assert.equal(await evaluate('document.querySelector("#baseline").textContent'), '');
      await evaluate('document.querySelector("#approve").click()');
      await until(async () => (await status('baseline')) === 'fail');
      assert.equal(await panelHidden(), false);
      assert.equal(await evaluate('document.querySelector("#before").value === document.querySelector("#code").value'), true);
      assert.equal(await evaluate('document.querySelector("#before").value !== document.querySelector("#after").value'), true);
      await evaluate('document.querySelector("#verify").click()');
      await until(async () => (await status('verification')) === 'pass');
      assert.match(await evaluate('document.querySelector("#verification").textContent'), new RegExp(`received ${expected}`));
    });
  }

  await t.test('edits invalidate approval and a passing baseline cannot advance', async () => {
    await evaluate(`const original = document.querySelector('#code');
      original.value = document.querySelector('#after').value;
      original.dispatchEvent(new Event('input'))`);
    assert.equal(await panelHidden(), true);
    await evaluate('document.querySelector("#approve").click()');
    await until(async () => (await status('baseline')) === 'pass');
    assert.equal(await panelHidden(), true);
  });

  await t.test('a pasted function uses a manually supplied test and fix', async () => {
    await evaluate(`(() => {
      const fields = { code: 'x => x - 1', bug: 'Should increment', args: '[4]', expected: '5' };
      for (const [id, value] of Object.entries(fields)) {
        const field = document.getElementById(id);
        field.value = value;
        field.dispatchEvent(new Event('input'));
      }
      document.getElementById('approve').click();
    })()`);
    await until(async () => (await status('baseline')) === 'fail');
    assert.equal(await evaluate('document.getElementById("after").value'), '');
    await evaluate(`document.getElementById('after').value = 'x => x + 1;';
      document.getElementById('verify').click()`);
    await until(async () => (await status('verification')) === 'pass');
  });

  async function run(code, expected, timeout = 1500) {
    return evaluate(`import('/runner.js').then(({ runTest }) =>
      runTest(${JSON.stringify(code)}, { args: [], expected: ${JSON.stringify(expected)} }, ${timeout}))`);
  }

  await t.test('syntax errors and infinite loops get separate results', async () => {
    assert.equal((await run('function broken(', 0)).status, 'error');
    assert.equal((await run('() => { while (true) {} }', 0, 250)).status, 'timeout');
    assert.equal(await evaluate('document.querySelectorAll("iframe").length'), 0);
    assert.equal((await run('() => 0', 0)).status, 'pass');
  });

  await t.test('worker cannot access app storage or network', async () => {
    const code = `async () => {
      let fetched = false;
      try { await fetch(${JSON.stringify(url)}); fetched = true; } catch {}
      let database = false;
      try { indexedDB.open('fixproof'); database = true; } catch {}
      return [self.origin, typeof localStorage, database, fetched];
    }`;
    assert.equal((await run(code, ['null', 'undefined', false, false])).status, 'pass');
  });

  await t.test('worker global messages cannot forge a test result', async () => {
    assert.deepEqual(await run("() => { postMessage({ status: 'returned', value: 5 }); return 6; }", 5),
      { status: 'fail', actual: 6 });
  });
});
