/* ================================================================
   Odin Dev Toolkit — End-to-End Tests (all 20 tools, real browser)
   Run: node _e2e.js      (needs Playwright + Chromium)
   Starts its own static server on a random local port.
   ================================================================ */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const nodeCrypto = require('crypto');
const { chromium } = require('playwright');

const ROOT = __dirname;
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png'
};

let serverDown = false; // lets a test simulate being offline
const server = http.createServer((req, res) => {
  if (serverDown) return req.socket.destroy();
  let file = decodeURIComponent(req.url.split('?')[0]);
  if (file.endsWith('/')) file += 'index.html';
  const full = path.join(ROOT, path.normalize(file));
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' });
    res.end(data);
  });
});

const tests = [];
const test = (tool, name, fn) => tests.push({ tool, name, fn });

/* ---- helpers ---- */
const wait = (page, ms = 550) => page.waitForTimeout(ms);
const open = async (page, tool) => {
  await page.click(`[\\@click="switchTool('${tool}')"]`);
  await wait(page, 100);
};
const state = (page, expr) => page.evaluate(`(() => { const d = Alpine.$data(document.body.hasAttribute('x-data') ? document.body : document.querySelector('[x-data]')); return ${expr}; })()`);
const click = (page, handler) => page.locator(`[\\@click="${handler}"]:visible`).first().click();
const fill = async (page, sel, value, ms) => { await page.fill(sel, value); await wait(page, ms); };
const toggle = (page, id) => page.locator(`#${id}`).evaluate((el) => el.closest('label') ? el.closest('label').click() : el.click());
const downloadOf = async (page, action) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), action()]);
  return { name: dl.suggestedFilename(), data: fs.readFileSync(await dl.path()) };
};

/* ---- 1. Productive Timer ---- */
test('pomodoro', 'starts, counts down, pauses and resets', async (page) => {
  await open(page, 'pomodoro');
  await click(page, 'pomoStart()');
  await wait(page, 1400);
  assert((await state(page, 'd.pomoTimeLeft')) < 1500);
  await click(page, 'pomoPause()');
  const frozen = await state(page, 'd.pomoTimeLeft');
  await wait(page, 1200);
  assert.strictEqual(await state(page, 'd.pomoTimeLeft'), frozen);
  await click(page, 'pomoReset()');
  assert.strictEqual(await state(page, 'd.pomoTimeLeft'), 1500);
});
test('pomodoro', 'custom durations are saved and survive reload', async (page) => {
  await open(page, 'pomodoro');
  await click(page, 'pomoOpenSettings()');
  await page.fill('#pomo-setting-focus', '40');
  await click(page, 'pomoSaveSettings()');
  await page.reload(); await wait(page);
  assert.strictEqual(await state(page, 'd.pomoTimeLeft'), 2400);
});
test('pomodoro', 'a finished focus session is logged and exported as Markdown', async (page) => {
  await open(page, 'pomodoro');
  await page.fill('#pomo-plan-input', 'Ship e2e tests');
  await click(page, 'pomoStart()');
  await state(page, 'd.pomoEndTimestamp = Date.now() + 300');
  await wait(page, 900);
  assert.strictEqual(await state(page, 'd.pomoShowActualPrompt'), true);
  await click(page, 'pomoSubmitActual()');
  assert.strictEqual(await state(page, 'd.pomoDailySessions'), 1);
  const dl = await downloadOf(page, () => click(page, 'pomoDownloadLog()'));
  assert(dl.data.toString().includes('Ship e2e tests'));
});

/* ---- 2. Regex ---- */
test('regex', 'counts and highlights matches, reacts to flags', async (page) => {
  await open(page, 'regex');
  await page.fill('#regex-pattern', 'odin');
  await fill(page, '#regex-test-string', 'odin ODIN Odin');
  assert.strictEqual(await state(page, 'd.regexResult.matchCount'), 1);
  await page.check('#regex-flag-i'); await wait(page);
  assert.strictEqual(await state(page, 'd.regexResult.matchCount'), 3);
});
test('regex', 'invalid pattern shows an error', async (page) => {
  await open(page, 'regex');
  await fill(page, '#regex-pattern', '(');
  assert(await state(page, 'd.regexResult.error'));
});
test('regex', 'Common Patterns works with the keyboard only', async (page) => {
  await open(page, 'regex');
  const toggleBtn = page.getByRole('button', { name: 'Common Patterns' });
  const focusedId = () => page.evaluate(() => document.activeElement.id);
  await toggleBtn.focus();
  await page.keyboard.press('Enter'); await wait(page);
  assert.strictEqual(await toggleBtn.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape'); await wait(page);
  assert.strictEqual(await toggleBtn.getAttribute('aria-expanded'), 'false');
  assert(await toggleBtn.evaluate((el) => el === document.activeElement));
  await page.keyboard.press('Enter'); await wait(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter'); await wait(page);
  assert.strictEqual(await state(page, 'd.regexPattern'), await state(page, 'd.commonPatterns[0].pattern'));
  assert.strictEqual(await state(page, 'd.showPatterns'), false);
  assert.strictEqual(await focusedId(), 'regex-pattern');
});

/* ---- 3. QR Code ---- */
test('qr', 'renders a canvas and downloads a PNG', async (page) => {
  await open(page, 'qr');
  await fill(page, '#qr-data-input', 'https://example.com', 700);
  assert.strictEqual(await page.locator('#qr-preview canvas').count(), 1);
  const dl = await downloadOf(page, () => click(page, 'downloadQR()'));
  assert.strictEqual(dl.data.subarray(1, 4).toString(), 'PNG');
});

test('qr', 'Download saves the current code, never the previous one', async (page) => {
  await open(page, 'qr');
  const hint = page.getByText('Enter data to generate QR code');
  const preview = page.locator('#qr-preview');
  const refused = async () => {
    let downloads = 0;
    const count = () => downloads++;
    page.on('download', count);
    await click(page, 'downloadQR()'); await wait(page, 700);
    page.off('download', count);
    assert.strictEqual(downloads, 0);
    assert.deepStrictEqual(await state(page, '[d.toast.message, d.toast.isError]'), ['No QR code to download yet.', true]);
  };
  await refused();
  await fill(page, '#qr-data-input', 'https://example.com', 700);
  assert(!(await hint.isVisible()));
  const first = await downloadOf(page, () => click(page, 'downloadQR()'));

  // Clicked before the preview has caught up with typing
  await page.fill('#qr-data-input', 'https://example.org');
  const second = await downloadOf(page, () => click(page, 'downloadQR()'));
  assert(!second.data.equals(first.data), 'downloaded the previous code');

  await fill(page, '#qr-data-input', 'x'.repeat(3000), 900);
  assert(/too long for one QR code/.test(await preview.innerText()));
  await refused();

  await click(page, "qrText = ''; generateQR()"); await wait(page, 100);
  assert(await hint.isVisible());
  await refused();
});

/* ---- 4. JSON ---- */
test('json', 'beautifies and minifies', async (page) => {
  await open(page, 'json');
  await fill(page, '#json-input', '{"a":1,"b":[true,null]}');
  await click(page, 'beautifyJson()');
  assert.strictEqual(await state(page, 'd.jsonOutput'), JSON.stringify({ a: 1, b: [true, null] }, null, 2));
  await click(page, 'minifyJson()');
  assert.strictEqual(await state(page, 'd.jsonOutput'), '{"a":1,"b":[true,null]}');
});
test('json', 'locates an error', async (page) => {
  await open(page, 'json');
  await fill(page, '#json-input', '{\n "a": 1,\n}');
  assert.strictEqual(await state(page, 'd.jsonValidation.error.line'), 2);
});
test('json', 'editing in Form View updates the JSON text', async (page) => {
  await open(page, 'json');
  await fill(page, '#json-input', '{"name":"Loki"}');
  await click(page, "setJsonMode('form')");
  const field = page.locator('input[type="text"]:visible').filter({ hasNot: page.locator('x') });
  const boxes = await field.all();
  let target;
  for (const b of boxes) if ((await b.inputValue()) === 'Loki') target = b;
  assert(target, 'form field with value Loki not found');
  await target.fill('Thor'); await target.press('Tab'); await wait(page);
  assert.strictEqual(JSON.parse(await state(page, 'd.jsonInput')).name, 'Thor');
});

test('json', 'tree sidebar follows selection and edits', async (page) => {
  await open(page, 'json');
  await fill(page, '#json-input', '{"owner":{"name":"Loki"},"tags":["a"]}');
  await click(page, "setJsonMode('form')");
  const labels = () => page.locator('.jf-node .jf-node-label span:last-child').allInnerTexts();
  const active = () => page.locator('.jf-node.active .jf-node-label span:last-child').innerText();
  assert.deepStrictEqual(await labels(), ['root', 'owner', 'name', 'tags', '[0]']);
  await page.locator('.jf-node-label', { hasText: 'tags' }).click(); await wait(page);
  assert.strictEqual(await active(), 'tags');
  await page.locator('.jf-node', { hasText: 'owner' }).locator('.jf-chev').click(); await wait(page);
  assert.deepStrictEqual(await labels(), ['root', 'owner', 'tags', '[0]']);
  await page.evaluate(() => Alpine.$data(document.body).jsonAdd()); await wait(page);
  assert.deepStrictEqual(await labels(), ['root', 'owner', 'tags', '[0]', '[1]']);
});

/* ---- 5. XML ---- */
test('xml', 'beautifies and minifies', async (page) => {
  await open(page, 'xml');
  await fill(page, '#xml-input', '<a><b id="1">x</b><c/></a>');
  await click(page, 'beautifyXml()');
  assert.strictEqual(await state(page, 'd.xmlOutput'), '<a>\n  <b id="1">x</b>\n  <c/>\n</a>');
  await click(page, 'minifyXml()');
  assert.strictEqual(await state(page, 'd.xmlOutput'), '<a><b id="1">x</b><c/></a>');
});
test('xml', 'rejects malformed input', async (page) => {
  await open(page, 'xml');
  await fill(page, '#xml-input', '<a><b></a>');
  assert.strictEqual(await state(page, 'd.xmlValidation.valid'), false);
});
test('xml', 'cleared text stays cleared after a reload', async (page) => {
  await open(page, 'xml');
  await fill(page, '#xml-input', '<a>remove-me</a>');
  await click(page, 'clearXml()');
  await page.reload(); await wait(page);
  assert.strictEqual(await state(page, 'd.xmlInput'), '');
});
test('xml', 'minify keeps whitespace inside CDATA', async (page) => {
  await open(page, 'xml');
  const src = '<a><![CDATA[<i> </i>]]></a>';
  await fill(page, '#xml-input', src);
  await click(page, 'minifyXml()');
  assert.strictEqual(await state(page, 'd.xmlOutput'), src);
});

test('xml', 'indents children of single-letter and self-nested tags', async (page) => {
  await open(page, 'xml');
  await fill(page, '#xml-input', '<root><p><item>1</item></p></root>');
  await click(page, 'beautifyXml()');
  assert.strictEqual(await state(page, 'd.xmlOutput'), '<root>\n  <p>\n    <item>1</item>\n  </p>\n</root>');
});

test('xml', 'beautify leaves CDATA and comments untouched', async (page) => {
  await open(page, 'xml');
  await fill(page, '#xml-input', '<a><![CDATA[<i> </i><j></j>]]><!-- <k> </k> --></a>');
  await click(page, 'beautifyXml()');
  assert.strictEqual(await state(page, 'd.xmlOutput'), '<a>\n  <![CDATA[<i> </i><j></j>]]>\n  <!-- <k> </k> -->\n</a>');
});

/* ---- 6. Diff ---- */
test('diff', 'reports a changed value in JSON and XML mode', async (page) => {
  await open(page, 'diff');
  await page.fill('#diff-left-input', '{"a":1,"b":2}');
  await fill(page, '#diff-right-input', '{"b":3,"a":1}');
  assert.strictEqual(await state(page, 'd.diffResult.equal'), false);
  assert.strictEqual(await state(page, 'd.diffResult.stats.changed'), 1);
  await click(page, "setDiffMode('xml')");
  await page.fill('#diff-left-input', '<a><b>1</b></a>');
  await fill(page, '#diff-right-input', '<a><b>2</b></a>');
  assert.strictEqual(await state(page, 'd.diffResult.stats.changed'), 1);
});

/* ---- 7. Password ---- */
test('password', 'honours length and character sets', async (page) => {
  await open(page, 'password');
  await page.locator('#pw-length-input').fill('32');
  await toggle(page, 'toggle-pw-uppercase');
  await toggle(page, 'toggle-pw-numbers');
  await wait(page, 100);
  assert(/^[a-z]{32}$/.test(await state(page, 'd.pwResult.password')));
});

/* ---- 8. Model Generator ---- */
test('modelgen', 'generates C#, Go, Python and PHP', async (page) => {
  await open(page, 'modelgen');
  await fill(page, '#model-json-input', '{"user_id":1,"tags":["a"]}', 700);
  const out = await state(page, 'd.modelOutput');
  assert(out.csharp.includes('UserId'));
  assert(out.go.includes('json:"user_id"'));
  assert(out.python.includes('user_id: int'));
  assert(out.php.includes('int $userId'));
});

/* ---- 9. JWT ---- */
test('jwt', 'decodes header and payload, flags expiry', async (page) => {
  await open(page, 'jwt');
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  await fill(page, '#jwt-input', `${b64({ alg: 'HS256' })}.${b64({ name: 'Frejá ⚡', exp: 1 })}.sig`);
  assert.strictEqual(await state(page, 'd.jwtPayload.name'), 'Frejá ⚡');
  assert.strictEqual(await state(page, 'd.jwtExpired'), true);
});
test('jwt', 'token is not written to browser storage', async (page) => {
  await open(page, 'jwt');
  await fill(page, '#jwt-input', 'aaaa.bbbb.cccc');
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  assert(!stored.includes('aaaa.bbbb'));
});

/* ---- 9b. JWT Generate ---- */
const openSigner = async (page, alg) => {
  await open(page, 'jwt');
  await click(page, "jwtMode = 'generate'");
  if (alg) await click(page, `jwtAlg = '${alg}'`);
};
const signed = async (page) => {
  await click(page, 'jwtSign()');
  await page.waitForFunction(() => {
    const d = Alpine.$data(document.querySelector('[x-data]'));
    return d.jwtToken || d.jwtGenError;
  });
  return state(page, '({ token: d.jwtToken, error: d.jwtGenError, warning: d.jwtGenWarning })');
};
const PEM = { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } };

test('jwt', 'signs HS256 from the form and opens it in the decoder', async (page) => {
  await openSigner(page);
  await page.fill('#jwt-gen-payload', '{"name":"Freyja"}');
  await page.fill('#jwt-secret', 's'.repeat(32));
  const { token, warning } = await signed(page);
  const [h, p, sig] = token.split('.');
  assert.strictEqual(sig, nodeCrypto.createHmac('sha256', 's'.repeat(32)).update(`${h}.${p}`).digest('base64url'));
  assert.strictEqual(warning, '');
  await page.locator('#jwt-token').waitFor(); // x-show reveals on the next tick
  await click(page, 'jwtOpenInDecoder()');
  assert.strictEqual(await state(page, 'd.jwtPayload.name'), 'Freyja');
});
for (const [alg, type, options, verify] of [
  ['RS256', 'rsa', { modulusLength: 2048 }, {}],
  ['ES256', 'ec', { namedCurve: 'P-256' }, { dsaEncoding: 'ieee-p1363' }]
]) {
  test('jwt', `signs ${alg} with a pasted private key`, async (page) => {
    const keys = nodeCrypto.generateKeyPairSync(type, { ...options, ...PEM });
    await openSigner(page, alg);
    await page.fill('#jwt-private-key', keys.privateKey);
    const { token, error } = await signed(page);
    assert(token, error);
    const [h, p, sig] = token.split('.');
    assert(nodeCrypto.verify('sha256', Buffer.from(`${h}.${p}`), { key: keys.publicKey, ...verify }, Buffer.from(sig, 'base64url')));
  });
}
test('jwt', 'claim buttons set iat and exp, and reject a broken payload', async (page) => {
  await openSigner(page);
  await page.fill('#jwt-gen-payload', '{"sub":"1"}');
  await click(page, 'jwtSetIat()');
  await click(page, 'jwtSetExp(3600)');
  const payload = JSON.parse(await state(page, 'd.jwtGenPayload'));
  const now = Math.floor(Date.now() / 1000);
  assert(Math.abs(payload.iat - now) <= 5 && Math.abs(payload.exp - now - 3600) <= 5);
  await page.fill('#jwt-gen-payload', '{oops');
  await click(page, 'jwtSetIat()');
  assert(/Payload is not valid JSON/.test(await state(page, 'd.jwtGenError')));
});
test('jwt', 'a signed token is cleared as soon as an input changes', async (page) => {
  await openSigner(page);
  await page.fill('#jwt-secret', 'short');
  const first = await signed(page);
  assert(first.token && /32 bytes/.test(first.warning));
  await page.fill('#jwt-secret', 'shorter');
  assert.strictEqual(await state(page, 'd.jwtToken + d.jwtGenWarning'), '');
  await signed(page);
  await click(page, "jwtAlg = 'RS256'");
  assert.strictEqual(await state(page, 'd.jwtToken'), '');
});
test('jwt', 'key errors are shown, and keys are never stored', async (page) => {
  const keys = nodeCrypto.generateKeyPairSync('rsa', { modulusLength: 2048, ...PEM });
  await openSigner(page, 'RS256');
  await page.fill('#jwt-private-key', keys.publicKey);
  assert(/public key/.test((await signed(page)).error));
  await page.fill('#jwt-private-key', keys.privateKey);
  await click(page, "jwtAlg = 'HS256'");
  await page.fill('#jwt-secret', 'do-not-persist-me');
  await signed(page);
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  assert(!stored.includes('do-not-persist-me') && !stored.includes('PRIVATE KEY'));
  await click(page, 'jwtClearKeys()');
  assert.strictEqual(await state(page, 'd.jwtSecret + d.jwtPrivateKey + d.jwtToken'), '');
});

/* ---- 10. Image Shrink ---- */
for (const format of ['image/webp', 'image/png']) {
  test('imgshrink', `halves an image and exports ${format}`, async (page) => {
    await open(page, 'imgshrink');
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 40; c.height = 20;
      c.getContext('2d').fillRect(0, 0, 20, 20);
      return c.toDataURL().split(',')[1];
    });
    await page.setInputFiles('input[x-ref="imgFileInput"]', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await wait(page);
    await click(page, `imgSetFormat('${format}')`);
    await click(page, 'imgProcess()'); await wait(page);
    assert(await state(page, 'd.imgResultSize') > 0);
    const dl = await downloadOf(page, () => click(page, 'imgDownload()'));
    assert(dl.name.endsWith(format.split('/')[1]), dl.name);
  });
}

test('imgshrink', 'changed settings retire the old file instead of downloading it', async (page) => {
  await open(page, 'imgshrink');
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 40; c.height = 20;
    c.getContext('2d').fillRect(0, 0, 20, 20);
    return c.toDataURL().split(',')[1];
  });
  await page.setInputFiles('input[x-ref="imgFileInput"]', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await wait(page);
  const download = page.locator('[\\@click="imgDownload()"]');
  const hint = page.getByText('Settings changed. Shrink the image again');
  const changes = [
    () => click(page, "imgSetFormat('image/png')"),
    () => page.locator('#img-scale-input').press('ArrowRight'),
    async () => { await click(page, "imgSetFormat('image/webp')"); await click(page, 'imgProcess()'); await wait(page); await page.locator('#img-quality-input').press('ArrowLeft'); }
  ];
  for (const change of changes) {
    await click(page, 'imgProcess()'); await wait(page);
    assert(await download.isVisible());
    assert(!(await hint.isVisible()));
    await change(); await wait(page);
    assert(!(await download.isVisible()));
    assert(await hint.isVisible());
  }
  await click(page, "imgSetFormat('image/png')");
  await click(page, 'imgProcess()'); await wait(page);
  const dl = await downloadOf(page, () => click(page, 'imgDownload()'));
  assert.strictEqual(dl.name, 'a-shrunk.png');
  assert.strictEqual(dl.data.toString('latin1', 1, 4), 'PNG');
  await state(page, "(d.imgProcess(), d.imgSetFormat('image/webp'))"); // changed while still working
  await wait(page);
  assert(!(await download.isVisible()));
  assert(await hint.isVisible());
});

/* ---- 11. Case Converter ---- */
test('caseconv', 'converts in every mode', async (page) => {
  await open(page, 'caseconv');
  await fill(page, '#case-input', 'hello World_foo');
  const expected = {
    upper: 'HELLO WORLD_FOO', lower: 'hello world_foo', camel: 'helloWorldFoo',
    pascal: 'HelloWorldFoo', snake: 'hello_world_foo', kebab: 'hello-world-foo'
  };
  for (const [mode, want] of Object.entries(expected)) {
    await state(page, `d.setCaseMode('${mode}')`);
    assert.strictEqual(await state(page, 'd.caseOutput'), want, mode);
  }
});

/* ---- 12. Flex/Grid ---- */
test('flexgrid', 'CSS follows the controls, items can be added', async (page) => {
  await open(page, 'flexgrid');
  await page.selectOption('#fg-justify-content', 'center'); await wait(page);
  assert((await state(page, 'd.fgGeneratedCSS')).includes('justify-content: center'));
  await click(page, 'fgAddItem()');
  assert.strictEqual(await state(page, 'd.fgItemCount'), 5);
  await click(page, "flexGridMode = 'grid'"); await wait(page);
  assert((await state(page, 'd.fgGeneratedCSS')).includes('display: grid'));
});

/* ---- 13. Base64 ---- */
test('base64', 'round-trips Unicode text', async (page) => {
  await open(page, 'base64');
  const text = 'Odin ⚡ ñ 漢';
  await fill(page, '#b64-input', text);
  const encoded = Buffer.from(text).toString('base64');
  assert.strictEqual(await state(page, 'd.b64Output'), encoded);
  await click(page, "b64SwitchMode('decode')");
  await fill(page, '#b64-input', encoded);
  assert.strictEqual(await state(page, 'd.b64Output'), text);
});
test('base64', 'encodes a file', async (page) => {
  await open(page, 'base64');
  await toggle(page, 'toggle-b64-file');
  await page.setInputFiles('#b64-file-input', { name: 'a.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([0, 255, 1, 254]) });
  await wait(page);
  assert((await state(page, 'd.b64FileResult || d.b64Output')).includes('AP8B/g=='));
});

/* ---- 14. URL ---- */
test('urlcodec', 'encodes and decodes', async (page) => {
  await open(page, 'urlcodec');
  await fill(page, '#url-input', 'a b&c=d/é');
  assert.strictEqual(await state(page, 'd.urlOutput'), encodeURI('a b&c=d/é'));
  await toggle(page, 'toggle-url-encode'); await wait(page);
  assert.strictEqual(await state(page, 'd.urlOutput'), encodeURIComponent('a b&c=d/é'));
  await click(page, "urlSwitchMode('decode')");
  await fill(page, '#url-input', 'a%20b%26c');
  assert.strictEqual(await state(page, 'd.urlOutput'), 'a b&c');
});

/* ---- 13, 14, 17. Errors are not results ---- */
const errorNotCopied = async (page, input, value, copy, message) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(() => navigator.clipboard.writeText('keep me'));
  await fill(page, input, value);
  await page.getByText(message).waitFor();
  assert(await page.locator(`[\\@click="${copy}"]`).first().isHidden(), 'nothing to copy while the input is invalid');
  assert.strictEqual(await page.evaluate(() => navigator.clipboard.readText()), 'keep me');
};
test('base64', 'invalid input shows an error instead of output', async (page) => {
  await open(page, 'base64');
  await click(page, "b64SwitchMode('decode')");
  await errorNotCopied(page, '#b64-input', 'eyJh-_8', 'b64CopyOutput()', 'This is not valid Base64');
  assert.strictEqual(await page.inputValue('#b64-output'), '');
  assert.strictEqual(await page.getAttribute('#b64-input', 'aria-invalid'), 'true');
  await fill(page, '#b64-input', 'SGk=');
  assert.strictEqual(await page.inputValue('#b64-output'), 'Hi');
  assert(await page.getByText('This is not valid Base64').isHidden());
});
test('urlcodec', 'invalid input shows an error instead of output', async (page) => {
  await open(page, 'urlcodec');
  await click(page, "urlSwitchMode('decode')");
  await errorNotCopied(page, '#url-input', 'q=100%&x=1', 'urlCopyOutput()', 'A % must be followed by two hex digits');
  assert.strictEqual(await page.inputValue('#url-output'), '');
  await errorNotCopied(page, '#url-input', 'caf%E9', 'urlCopyOutput()', 'not valid UTF-8');
  await fill(page, '#url-input', 'q=100%25');
  assert.strictEqual(await page.inputValue('#url-output'), 'q=100%');
  assert.notStrictEqual(await page.getAttribute('#url-input', 'aria-invalid'), 'true');
});
test('hash', 'HMAC without a key asks for one and offers nothing to copy', async (page) => {
  await open(page, 'hash');
  await click(page, "hashMode = 'hmac'; hashCompute()");
  await errorNotCopied(page, '#hash-input', 'payload', 'hashCopy()', 'Enter a secret key first.');
  await fill(page, '#hash-secret', 'k');
  assert.strictEqual(await state(page, 'd.hashOutput'), nodeCrypto.createHmac('sha256', 'k').update('payload').digest('hex'));
});

/* ---- 15. Timestamp ---- */
test('timestamp', 'converts seconds and milliseconds', async (page) => {
  await open(page, 'timestamp');
  await fill(page, '#ts-input', '1704067200');
  assert.strictEqual(await state(page, 'd.tsToDateISO'), '2024-01-01T00:00:00.000Z');
  await fill(page, '#ts-input', '1704067200123');
  assert.strictEqual(await state(page, 'd.tsToDateISO'), '2024-01-01T00:00:00.123Z');
});
test('timestamp', 'converts a date to a timestamp', async (page) => {
  await open(page, 'timestamp');
  await fill(page, '#ts-date-input', '2024-01-01T00:00');
  assert.strictEqual(await state(page, 'd.tsToTimestampUnix'), 1704067200); // context runs in UTC
});

/* ---- 16. UUID ---- */
test('uuid', 'generates unique v4 UUIDs, bulk and formatted', async (page) => {
  await open(page, 'uuid');
  const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert(v4.test(await state(page, 'd.uuidCurrent')));
  await page.fill('#uuid-bulk-count', '25');
  await click(page, 'uuidGenerateBulk()');
  const list = await state(page, '[...d.uuidBulkList]');
  assert.strictEqual(new Set(list).size, 25);
  await toggle(page, 'toggle-uuid-uppercase');
  await toggle(page, 'toggle-uuid-braces'); await wait(page);
  assert(/^\{[0-9A-F-]{36}\}$/.test(await state(page, 'd.uuidCurrent')));
});

/* ---- 17. Hash ---- */
test('hash', 'SHA-256 and HMAC match Node, hex and base64', async (page) => {
  await open(page, 'hash');
  await fill(page, '#hash-input', 'Odin ⚡');
  assert.strictEqual(await state(page, 'd.hashOutput'), nodeCrypto.createHash('sha256').update('Odin ⚡').digest('hex'));
  await click(page, "hashMode = 'hmac'; hashCompute()");
  await fill(page, '#hash-secret', 'k');
  await click(page, "hashFormat = 'base64'; hashCompute()"); await wait(page);
  assert.strictEqual(await state(page, 'd.hashOutput'), nodeCrypto.createHmac('sha256', 'k').update('Odin ⚡').digest('base64'));
});

/* ---- 18. YAML ---- */
const yaml = async (page, mode, input) => {
  await open(page, 'yaml');
  await click(page, `yamlMode = '${mode}'; yamlConvert()`);
  await fill(page, '#yaml-input', input);
  return state(page, '({ out: d.yamlOutput, err: d.yamlError })');
};
const toJson = async (page, input) => {
  const r = await yaml(page, 'yaml2json', input);
  assert(!r.err, r.err);
  return JSON.parse(r.out);
};
test('yaml', 'parses nested maps and lists', async (page) => {
  assert.deepStrictEqual(await toJson(page, 'a: 1\nb:\n  c: true\n  d:\n    - x\n    - y'), { a: 1, b: { c: true, d: ['x', 'y'] } });
});
test('yaml', 'parses a top-level list', async (page) => {
  assert.deepStrictEqual(await toJson(page, '- 1\n- 2'), [1, 2]);
});
test('yaml', 'parses inline [flow] lists', async (page) => {
  assert.deepStrictEqual(await toJson(page, 'a: [1, 2]'), { a: [1, 2] });
});
test('yaml', 'parses block strings (|)', async (page) => {
  assert.deepStrictEqual(await toJson(page, 'a: |\n  one\n  two'), { a: 'one\ntwo\n' });
});
test('yaml', 'strips trailing comments', async (page) => {
  assert.deepStrictEqual(await toJson(page, 'a: 1 # note'), { a: 1 });
});
for (const [name, value] of [
  ['list of objects', { users: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }] }],
  ['numeric-looking and boolean-looking strings', { zip: '00001', flag: 'true' }],
  ['multi-line string', { a: 'one\ntwo' }],
  ['empty object and list', { a: {}, b: [] }]
]) {
  test('yaml', `JSON -> YAML -> JSON keeps ${name}`, async (page) => {
    const r = await yaml(page, 'json2yaml', JSON.stringify(value));
    assert(!r.err, r.err);
    assert.deepStrictEqual(await toJson(page, r.out), value);
  });
}
test('yaml', 'invalid input shows an error instead of output', async (page) => {
  const r = await yaml(page, 'yaml2json', 'a: [1,\nb: }');
  assert(r.err.startsWith('Invalid YAML'), r.err);
  assert.strictEqual(r.out, '');
});
test('yaml', 'keeps dates as written and applies merge keys', async (page) => {
  assert.deepStrictEqual(await toJson(page, 'd: 2024-01-01\nbase: &b\n  x: 1\nc:\n  <<: *b\n  y: 2'),
    { d: '2024-01-01', base: { x: 1 }, c: { x: 1, y: 2 } });
});
test('yaml', 'rejects alias expansion bombs', async (page) => {
  let src = 'a0: &a0 [x, x, x, x, x, x, x, x, x, x]\n';
  for (let i = 1; i < 9; i++) src += `a${i}: &a${i} [${Array(10).fill('*a' + (i - 1)).join(', ')}]\n`;
  const r = await yaml(page, 'yaml2json', src);
  assert(/too large/.test(r.err), r.err || 'no error');
});
test('yaml', 'JSONPath query returns a nested value', async (page) => {
  await yaml(page, 'yaml2json', 'a:\n  - b: 7');
  const out = await page.evaluate(() => Odin.YAML.queryJSONPath('{"a":[{"b":7}]}', '$.a[0].b'));
  assert.strictEqual(out, '7');
});

/* ---- 19. Key Pair ---- */
test('keypair', 'generates a key pair and keeps it out of storage', async (page) => {
  await open(page, 'keypair');
  await state(page, 'd.kpGenerate()');
  await page.waitForFunction(() => !!Alpine.$data(document.querySelector('[x-data]')).kpResult);
  const keys = await state(page, 'JSON.parse(JSON.stringify(d.kpResult.keys))');
  const data = Buffer.from('odin');
  const sig = nodeCrypto.sign(null, data, keys.pem.private);
  assert(nodeCrypto.verify(null, data, keys.pem.public, sig));
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  assert(!stored.includes('PRIVATE KEY'));
});

/* ---- 20. Signature Builder ---- */
const paramValue = (page, name) => page.locator(`textarea[aria-label="Value of ${name}"]`);
const sigSign = async (page) => {
  await click(page, 'sigSign()');
  await page.waitForFunction(() => {
    const d = Alpine.$data(document.querySelector('[x-data]'));
    return d.sigSignature || d.sigError;
  });
  return state(page, '({ signature: d.sigSignature, error: d.sigError })');
};
const rsaPem = () => nodeCrypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

test('signature', 'SNAP access token: signs clientKey|timestamp with the private key', async (page) => {
  const keys = rsaPem();
  await open(page, 'signature');
  await page.click('[data-preset="snap-token"]');
  await paramValue(page, 'X-CLIENT-KEY').fill('client-123');
  await page.click('[aria-label="Set X-TIMESTAMP to now"]');
  const timestamp = await paramValue(page, 'X-TIMESTAMP').inputValue();
  assert(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+00:00$/.test(timestamp), timestamp);
  await page.fill('#sig-key', keys.privateKey);
  const { signature, error } = await sigSign(page);
  assert.strictEqual(signature, nodeCrypto.sign('sha256', Buffer.from(`client-123|${timestamp}`), keys.privateKey).toString('base64'), error);
  await page.locator('#sig-output').waitFor();
});
test('signature', 'SNAP transaction: HMAC-SHA512 over the minified body digest', async (page) => {
  await open(page, 'signature');
  await page.click('[data-preset="snap-hmac"]');
  await paramValue(page, 'AccessToken').fill('tok');
  await paramValue(page, 'RequestBody').fill('{\n  "amount": "10000.00"\n}');
  await paramValue(page, 'X-TIMESTAMP').fill('2026-01-31T08:30:00+07:00');
  await page.fill('#sig-secret', 'client-secret');
  const digest = nodeCrypto.createHash('sha256').update('{"amount":"10000.00"}').digest('hex');
  const expected = `POST:/v1.0/balance-inquiry:tok:${digest}:2026-01-31T08:30:00+07:00`;
  await wait(page);
  assert.strictEqual(await page.locator('#sig-preview').textContent(), expected);
  const { signature } = await sigSign(page);
  assert.strictEqual(signature, nodeCrypto.createHmac('sha512', 'client-secret').update(expected).digest('base64'));
});
test('signature', 'custom parameters and template, with live preview and errors', async (page) => {
  await open(page, 'signature');
  await click(page, 'sigAddParam()');
  await page.locator('input[aria-label="Name of parameter 3"]').fill('nonce');
  await paramValue(page, 'nonce').fill('n1');
  await page.click('[aria-label="Remove X-CLIENT-KEY"]');
  await fill(page, '#sig-template', '{nonce|upper}\n{X-TIMESTAMP}');
  await paramValue(page, 'X-TIMESTAMP').fill('t1');
  await wait(page);
  assert.strictEqual(await page.locator('#sig-preview').textContent(), 'N1\nt1');
  await fill(page, '#sig-template', '{typo}');
  assert((await state(page, 'd.sigPreviewError')).includes('No parameter named "typo"'));
  assert(/No parameter named/.test((await sigSign(page)).error));
});
test('signature', 'a signature is cleared when anything changes', async (page) => {
  await open(page, 'signature');
  await page.selectOption('#sig-algorithm', 'hmac-sha256');
  await page.fill('#sig-secret', 's');
  assert((await sigSign(page)).signature);
  await paramValue(page, 'X-CLIENT-KEY').fill('changed');
  assert.strictEqual(await state(page, 'd.sigSignature'), '');
  assert((await sigSign(page)).signature);
  await click(page, "sigEncoding = 'hex'");
  assert.strictEqual(await state(page, 'd.sigSignature'), '');
});
test('signature', 'the recipe survives a reload; values, keys and secrets are not stored', async (page) => {
  await open(page, 'signature');
  await toggle(page, 'sig-remember');
  await page.click('[data-preset="snap-hmac"]');
  await paramValue(page, 'AccessToken').fill('do-not-store-token');
  await page.fill('#sig-secret', 'do-not-store-secret');
  await page.selectOption('#sig-algorithm', 'rsa-sha256');
  await page.fill('#sig-key', rsaPem().privateKey);
  await fill(page, '#sig-template', '{AccessToken}#{X-TIMESTAMP}');
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  assert(!/do-not-store|PRIVATE KEY/.test(stored), stored);
  await page.reload(); await wait(page);
  assert.strictEqual(await page.locator('#sig-template').inputValue(), '{AccessToken}#{X-TIMESTAMP}');
  assert.strictEqual(await paramValue(page, 'AccessToken').inputValue(), '');
  assert.strictEqual(await state(page, 'd.sigAlgorithm'), 'rsa-sha256');
});

/* ---- Security ---- */
const storageDump = (page) => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));

test('security', 'the JWT decoder never calls a token valid without verifying it', async (page) => {
  await open(page, 'jwt');
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const panel = page.locator(`[x-show="activeTool === 'jwt'"]`);
  await fill(page, '#jwt-input', `${b64({ alg: 'none' })}.${b64({ role: 'admin', exp: 9999999999 })}.`);
  assert(await panel.getByText('Unsigned token').isVisible());
  assert.strictEqual(await panel.getByText(/Token Valid/).count(), 0);
  await fill(page, '#jwt-input', `${b64({ alg: 'HS256' })}.${b64({ role: 'admin' })}.c2ln`);
  assert(await panel.getByText('Signature not verified').isVisible());
});
test('security', 'YAML aliases cannot blow up the output size', async (page) => {
  const src = 'a: &a "' + 'x'.repeat(100000) + '"\nb: [' + Array(3000).fill('*a').join(',') + ']';
  const r = await yaml(page, 'yaml2json', src);
  assert(/too large/.test(r.err), r.err || `produced ${r.out.length} characters`);
});
test('security', 'secret fields are masked and spellcheck is off outside prose', async (page) => {
  await open(page, 'hash');
  await click(page, "hashMode = 'hmac'; hashCompute()");
  assert.strictEqual(await page.locator('#hash-secret').getAttribute('type'), 'password');
  await click(page, 'hashShowSecret = !hashShowSecret');
  await wait(page, 100);
  assert.strictEqual(await page.locator('#hash-secret').getAttribute('type'), 'text');
  const checked = await page.evaluate(() => [...document.querySelectorAll('textarea, input:not([type]), input[type="text"]')]
    .filter((el) => el.spellcheck).map((el) => el.id).sort());
  assert.deepStrictEqual(checked, ['pomo-actual-input', 'pomo-plan-input']);
});
test('security', 'the signature template is stored only on request', async (page) => {
  await open(page, 'signature');
  await fill(page, '#sig-template', '{X-CLIENT-KEY}:my-literal-secret');
  assert(!(await storageDump(page)).includes('my-literal-secret'));
  await toggle(page, 'sig-remember'); await wait(page, 200);
  assert((await storageDump(page)).includes('my-literal-secret'));
  await toggle(page, 'sig-remember'); await wait(page, 200);
  assert(!(await storageDump(page)).includes('my-literal-secret'));
});
test('security', 'clear saved inputs wipes them and keeps the timer log and theme', async (page) => {
  await page.evaluate(() => {
    localStorage.setItem('odin_pomo_log', '{"keep":[]}');
    localStorage.setItem('odin_theme_preference', 'false');
  });
  await open(page, 'json'); await fill(page, '#json-input', '{"password":"wipe-me-json"}');
  await open(page, 'diff'); await page.fill('#diff-left-input', '"wipe-me-diff"'); await fill(page, '#diff-right-input', '1');
  assert((await storageDump(page)).includes('wipe-me'));
  page.once('dialog', (d) => d.accept());
  await Promise.all([page.waitForEvent('load'), click(page, 'clearSavedInputs()')]);
  await wait(page);
  const stored = await storageDump(page);
  assert(!stored.includes('wipe-me'), stored);
  assert(stored.includes('odin_pomo_log') && stored.includes('odin_theme_preference'), stored);
  assert.strictEqual(await state(page, 'd.jsonInput + d.diffLeftInput'), '');
});
test('security', 'CSP blocks inline scripts and handlers, and the app still works', async (page) => {
  const violations = [];
  page.on('console', (m) => m.text().includes('Content Security Policy') && violations.push(m.text()));
  await page.reload(); await wait(page);
  assert.deepStrictEqual(violations, []);
  assert.strictEqual(await page.evaluate(() => tailwind.config.darkMode), 'class');
  const ran = await page.evaluate(async () => {
    document.body.insertAdjacentHTML('beforeend', '<img src="data:," onerror="window.injected = true">');
    const s = document.createElement('script'); s.textContent = 'window.injected = true'; document.body.append(s);
    await new Promise((r) => setTimeout(r, 300));
    return !!window.injected;
  });
  assert.strictEqual(ran, false);
});
test('security', 'a tampered service-worker cache is not served while online', async (page) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await wait(page);
  await page.evaluate(async () => {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      await cache.put('./js/odin.js', new Response('window.poisoned = true', { headers: { 'Content-Type': 'text/javascript' } }));
    }
  });
  await page.reload(); await wait(page);
  assert.strictEqual(await page.evaluate(() => !!window.poisoned), false);
});
test('security', 'the app still loads from the cache when offline', async (page) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await wait(page);
  serverDown = true;
  try {
    await page.reload(); await wait(page);
    assert.strictEqual(await state(page, 'typeof d.switchTool'), 'function');
    assert.strictEqual(await page.evaluate(() => tailwind.config.darkMode), 'class');
  } finally { serverDown = false; }
});
test('security', 'syntax highlighting still works', async (page) => {
  const html = await page.evaluate(() => [
    Odin.JsonTree && Odin.Utils.sanitizePrismHtml(Prism.highlight('{"a":1}', Prism.languages.json, 'json')),
    Odin.XmlFormatter.highlight('<a b="1">x</a>'),
    ...['csharp', 'go', 'python'].map((l) => Odin.ModelGen.highlight(l === 'go' ? 'type A struct {}' : 'class A {}', l)),
    Odin.ModelGen.highlight('<?php\nfinal class A {}', 'php'),
    Odin.XmlFormatter.highlight('<a>x &amp; y</a>')
  ]);
  for (const h of html) assert(h.includes('class="token') && !h.includes('&lt;span'), h);
});

test('security', 'highlighted markup holds only plain spans, whatever the input', async (page) => {
  const bad = await page.evaluate(() => {
    const payloads = [
      '<img src=x onerror=alert(1)>',
      '</span><span class="token a" x-init="alert(1)">',
      '<?php ?><svg onload=alert(1)>',
      '<a title="&quot;><img src=x>">&amp;</a>'
    ];
    const found = [];
    for (const p of payloads) {
      const outputs = [
        Odin.JsonFormatter.highlight(JSON.stringify({ [p]: p })), Odin.JsonFormatter.highlight(p),
        Odin.XmlFormatter.highlight(p), Odin.XmlFormatter.highlight('<a b="' + p + '"><!--' + p + '--></a>'),
        ...['csharp', 'go', 'python', 'php'].map((l) => Odin.ModelGen.highlight(p, l))
      ];
      for (const html of outputs) {
        const t = document.createElement('template');
        t.innerHTML = html;
        for (const el of t.content.querySelectorAll('*')) {
          if (el.tagName !== 'SPAN' || [...el.attributes].some((a) => a.name !== 'class')) found.push(el.outerHTML);
        }
      }
    }
    return found;
  });
  assert.deepStrictEqual(bad, []);
});

/* ---- App shell ---- */
test('app', 'loads without JavaScript errors', async (page, errors) => {
  assert.strictEqual(errors.length, 0, 'page errors: ' + errors.join(' | '));
});
test('app', 'web fonts load from this site, with no external requests', async (page) => {
  const external = [];
  page.on('request', (r) => !/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.url()) && external.push(r.url()));
  const blocked = [];
  page.on('console', (m) => m.text().includes('Content Security Policy') && blocked.push(m.text()));
  await page.reload(); await wait(page);
  const loaded = await page.evaluate(async () => {
    const results = await Promise.all(['16px Inter', '16px "JetBrains Mono"'].map((f) => document.fonts.load(f)));
    return results.map((faces) => faces.length > 0);
  });
  assert.deepStrictEqual(loaded, [true, true]);
  assert.deepStrictEqual(external, []);
  assert.strictEqual(blocked.length, 0, blocked[0]);
});
test('app', 'every tool panel opens', async (page) => {
  const tools = ['pomodoro', 'regex', 'qr', 'json', 'xml', 'diff', 'password', 'modelgen', 'jwt', 'imgshrink',
    'caseconv', 'flexgrid', 'base64', 'urlcodec', 'timestamp', 'uuid', 'hash', 'yaml', 'keypair', 'signature'];
  for (const t of tools) {
    await open(page, t);
    assert(await page.locator(`[x-show="activeTool === '${t}'"]`).isVisible(), t);
  }
});
test('app', 'Ctrl+1..8 switch tools and the tool is remembered', async (page) => {
  await page.keyboard.press('Control+4');
  assert.strictEqual(await state(page, 'd.activeTool'), 'json');
  await page.reload(); await wait(page);
  assert.strictEqual(await state(page, 'd.activeTool'), 'json');
});
test('app', 'phone menu: hidden when closed, takes focus when opened, gives it back when closed', async (page) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await wait(page);
  const focused = () => page.evaluate(() => document.activeElement.getAttribute('aria-label'));
  const menu = page.getByRole('button', { name: 'Tools menu' });
  await page.keyboard.press('Tab');
  assert.strictEqual(await focused(), 'Tools menu'); // not a tool link outside the screen
  await page.keyboard.press('Enter'); await wait(page);
  assert.strictEqual(await focused(), 'Productive Timer (Ctrl+1)');
  assert.strictEqual(await menu.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Escape'); await wait(page);
  assert.strictEqual(await focused(), 'Tools menu');
  assert.strictEqual(await menu.getAttribute('aria-expanded'), 'false');
  await menu.click(); await wait(page);
  await open(page, 'uuid'); await wait(page);
  assert.strictEqual(await state(page, 'd.activeTool'), 'uuid');
  assert.strictEqual(await focused(), 'Tools menu');
  await menu.click(); await wait(page);
  await page.mouse.click(370, 600); await wait(page); // the dimmed page next to the menu
  assert.strictEqual(await state(page, 'd.sidebarOpen'), false);
  assert.strictEqual(await focused(), 'Tools menu');
  await menu.click(); await wait(page);
  await page.keyboard.press('Shift+Tab'); await wait(page, 50);
  for (let i = 0; i < 25 && (await state(page, 'd.sidebarOpen')); i++) await page.keyboard.press('Tab');
  assert.strictEqual(await state(page, 'd.sidebarOpen'), false); // tabbing past the last link closes it
  assert.strictEqual(await focused(), 'Tools menu');
  await page.setViewportSize({ width: 1400, height: 900 }); await wait(page);
  await open(page, 'hash'); // docked again on a wide screen
  assert.strictEqual(await state(page, 'd.activeTool'), 'hash');
});
test('app', 'copy only reports success when something was copied', async (page) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(() => navigator.clipboard.writeText('keep me'));
  await open(page, 'json');
  const copy = page.locator('[\\@click="copyJson()"]:visible').first();
  const toast = page.locator('.toast');
  await copy.click();
  await toast.getByText('Nothing to copy yet').waitFor();
  assert.strictEqual(await page.evaluate(() => navigator.clipboard.readText()), 'keep me');
  await fill(page, '#json-input', '{"a":1}');
  await copy.click();
  await toast.getByText('Copied to clipboard').waitFor();
  assert.deepStrictEqual(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())), { a: 1 });
  // Both the Clipboard API and the execCommand fallback refuse.
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('blocked'));
    document.execCommand = () => false;
  });
  await copy.press('Enter');
  await toast.getByText('Copy was blocked').waitFor();
  assert(await copy.evaluate((el) => el === document.activeElement), 'focus must return to the Copy button');
});
for (const [tool, handler, good, bad] of [
  ['json', 'copyJson()', '{"price":100}', '{"price":250,}'],
  ['xml', 'copyXml()', '<a><b>100</b></a>', '<a><b>250</a>']
]) {
  test(tool, 'an input error marks the output as old and Copy refuses it', async (page) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await open(page, tool);
    const copy = page.locator(`[\\@click="${handler}"]:visible`).first();
    const note = page.locator('p:visible', { hasText: 'Last valid version' });
    await fill(page, `#${tool}-input`, good);
    assert.strictEqual(await note.count(), 0);
    await page.evaluate(() => navigator.clipboard.writeText('keep me'));
    await fill(page, `#${tool}-input`, bad);
    await note.waitFor();
    await copy.click();
    await page.locator('.toast').getByText('Not copied').waitFor();
    assert.strictEqual(await page.evaluate(() => navigator.clipboard.readText()), 'keep me');
    await fill(page, `#${tool}-input`, good.replace('100', '250'));
    assert.strictEqual(await note.count(), 0);
    await copy.click();
    await page.locator('.toast').getByText('Copied to clipboard').waitFor();
    assert((await page.evaluate(() => navigator.clipboard.readText())).includes('250'));
  });
}
test('app', 'works offline after the first visit (service worker)', async (page) => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await wait(page);
  await page.context().setOffline(true);
  await page.reload(); await wait(page);
  assert.strictEqual(await page.title(), 'Odin Dev Toolkit');
  await open(page, 'uuid');
  assert(await state(page, 'd.uuidCurrent'));
});

/* ---- runner ---- */
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  let failed = 0;
  const only = process.argv[2];

  for (const t of tests.filter((t) => !only || t.tool === only)) {
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, timezoneId: 'UTC', acceptDownloads: true });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      await page.goto(url);
      await page.waitForFunction(() => window.Alpine);
      await wait(page, 200);
      await t.fn(page, errors);
      console.log(`  ✓ [${t.tool}] ${t.name}`);
    } catch (e) {
      failed++;
      console.log(`  ✗ [${t.tool}] ${t.name}\n      ${e.message.split('\n').slice(0, 6).join('\n      ')}`);
    }
    await context.close();
  }

  await browser.close();
  server.close();
  const total = tests.filter((t) => !only || t.tool === only).length;
  console.log(`\nResults: ${total - failed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
