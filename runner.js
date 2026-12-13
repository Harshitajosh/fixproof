// This function runs inside an opaque-origin iframe. It has no app-side closures.
function sandbox() {
  addEventListener('message', ({ source, data }) => {
    if (source !== parent) return;

    const workerSource = `onmessage = async ({ data: { code, args, port } }) => {
      const send = port.postMessage.bind(port);
      const fail = () => send({ status: 'error' });
      try {
        const fn = Function('"use strict"; return (' + code + '\\n);')();
        if (typeof fn !== 'function') return fail();
        const value = await fn(...args);
        send({ status: 'returned', value });
      } catch {
        fail();
      }
    };`;
    const url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
    const worker = new Worker(url);
    const { port1, port2 } = new MessageChannel();
    function finish(result) {
      clearTimeout(deadline);
      worker.terminate();
      port1.close();
      URL.revokeObjectURL(url);
      parent.postMessage(result, '*');
    }
    const deadline = setTimeout(() => finish({ status: 'timeout' }), data.timeout);
    port1.onmessage = ({ data: result }) => finish(result);
    worker.onerror = () => finish({ status: 'error' });
    worker.postMessage({ ...data, port: port2 }, [port2]);
  }, { once: true });
}

function sameValue(actual, expected) {
  if (Object.is(actual, expected)) return true;
  if (!actual || !expected || typeof actual !== 'object' || typeof expected !== 'object') return false;
  if (Object.getPrototypeOf(actual) !== Object.getPrototypeOf(expected)) return false;
  if (Array.isArray(actual) && actual.length !== expected.length) return false;
  const keys = Object.keys(expected);
  return Object.keys(actual).length === keys.length &&
    keys.every(key => Object.hasOwn(actual, key) && sameValue(actual[key], expected[key]));
}

export function runTest(code, { args, expected }, timeout = 1500) {
  return new Promise(resolve => {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.setAttribute('sandbox', 'allow-scripts');
    const nonce = crypto.randomUUID();
    frame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}' 'unsafe-eval'; worker-src blob:; connect-src 'none'">
      <script nonce="${nonce}">(${sandbox.toString()})();</script>`;

    function finish(result) {
      clearTimeout(deadline);
      window.removeEventListener('message', receive);
      frame.remove();
      resolve(result);
    }

    function receive(event) {
      if (event.source !== frame.contentWindow || event.origin !== 'null') return;
      if (performance.now() >= expires) return finish({ status: 'timeout' });
      const { status, value: actual } = event.data;
      if (status !== 'returned') return finish({ status });
      try {
        finish({ status: sameValue(actual, expected) ? 'pass' : 'fail', actual });
      } catch {
        finish({ status: 'error' });
      }
    }

    const expires = performance.now() + timeout;
    const deadline = setTimeout(() => finish({ status: 'timeout' }), timeout);
    window.addEventListener('message', receive);
    const expression = code.trim().replace(/;$/, '');
    frame.onload = () => frame.contentWindow.postMessage({ code: expression, args, timeout }, '*');
    document.body.append(frame);
  });
}
