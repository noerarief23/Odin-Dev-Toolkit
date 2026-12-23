/* ================================================================
   Odin Dev Toolkit — Unit Tests
   Run: node _test.js
   ================================================================ */

// ---- Minimal test harness ----
let _passed = 0;
let _failed = 0;
let _currentSuite = '';

function describe(name, fn) {
  _currentSuite = name;
  console.log(`\n\x1b[1m▶ ${name}\x1b[0m`);
  fn();
}

function it(name, fn) {
  try {
    fn();
    _passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (e) {
    _failed++;
    console.log(`  \x1b[31m✗\x1b[0m ${name}`);
    console.log(`    \x1b[31m${e.message}\x1b[0m`);
  }
}

function assert(condition, msg = 'Assertion failed') {
  if (!condition) throw new Error(msg);
}

function assertEqual(a, b, msg) {
  if (a !== b) throw new Error(msg || `Expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

function assertDeepEqual(a, b, msg) {
  const as = JSON.stringify(a);
  const bs = JSON.stringify(b);
  if (as !== bs) throw new Error(msg || `Expected ${bs}, got ${as}`);
}

// ---- Mock browser globals for Node.js ----
globalThis.window = globalThis;
globalThis.sessionStorage = (() => {
  const store = {};
  return {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
})();
globalThis.localStorage = (() => {
  const store = {};
  return {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { for (const k of Object.keys(store)) delete store[k]; }
  };
})();
globalThis.document = {
  title: '',
  createElement: () => ({ style: {}, click() {}, select() {} }),
  body: { appendChild() {}, removeChild() {} },
  getElementById: () => null,
  addEventListener() {},
  execCommand() {}
};
globalThis.navigator = { clipboard: { writeText: async () => {} } };
globalThis.Notification = { permission: 'denied' };
globalThis.AudioContext = class { createOscillator() { return { type: '', frequency: { setValueAtTime() {} }, connect() { return this; }, start() {}, stop() {} }; } createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() { return this; } }; } get destination() { return {}; } get currentTime() { return 0; } get state() { return 'running'; } resume() {} close() {} };
globalThis.webkitAudioContext = globalThis.AudioContext;
globalThis.crypto = { getRandomValues: (arr) => { for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 0x100000000); return arr; } };
globalThis.DOMParser = class { parseFromString() { return { querySelector: () => null }; } };
globalThis.XMLSerializer = class { serializeToString() { return ''; } };
globalThis.URL = { createObjectURL() { return ''; }, revokeObjectURL() {} };
globalThis.Blob = class {};
globalThis.Worker = undefined; // no Worker in node
globalThis.Prism = undefined;  // no Prism in node
globalThis.lucide = undefined;
globalThis.setTimeout = globalThis.setTimeout;
globalThis.clearTimeout = globalThis.clearTimeout;
globalThis.clearInterval = globalThis.clearInterval;

// Load Odin — run in current context so `const Odin` becomes accessible
const fs = require('fs');
const vm = require('vm');
const odinCode = fs.readFileSync('./js/odin.js', 'utf8');
vm.runInThisContext(odinCode, { filename: 'odin.js' });

// ================================================================
//  Tests
// ================================================================

describe('Security: generated code and diff', () => {
  const gen = (object, options) => Odin.ModelGen.generateAll(JSON.stringify(object), options);
  const evil = 'a")] public static int X = Run(); //';

  it('C# keeps a hostile key inside the string literal', () => {
    const lines = gen({ [evil]: 1, 'b\u2028c': 2 }, { csUseJsonPropertyName: true }).csharp.split('\n');
    assert(lines.includes(`    [JsonPropertyName(${JSON.stringify(evil)})]`), lines.join('\n'));
    assert(lines.includes('    [JsonPropertyName("b\\u2028c")]'), 'U+2028 ends a line in C#');
  });

  it('Go keeps a hostile key inside the struct tag', () => {
    const go = gen({ 'b`\n}\nfunc init() {}\ntype X struct {\n Y int `': 1, 'q"uote': 2, plain_key: 3 }).go;
    assert(!go.split('\n').some((l) => l.startsWith('func ')), go);
    assert(go.includes('`json:"q\\"uote"`'), go);
    assert(go.includes('`json:"plain_key"`'), go);
    const fields = go.split('\n').filter((l) => l.startsWith('\t'));
    assertEqual(fields.length, 3, go);
  });

  it('a JSON parse error stays on one comment line', () => {
    const r = Odin.ModelGen.generateAll('[1,\nx\nRun()]');
    assertEqual(r.csharp.split(/[\r\n\u2028\u2029]/).length, 1, r.csharp);
  });

  it('diff reports differences under a __proto__ key', () => {
    const r = Odin.DiffChecker.compare('{"a":1,"__proto__":{"admin":true}}', '{"a":1}', 'json');
    assertEqual(r.equal, false);
    assert(r.leftNormalized.includes('__proto__'), r.leftNormalized);
  });
});

describe('Odin.Utils', () => {
  it('escapeHtml escapes &, <, >, ", \'', () => {
    assertEqual(Odin.Utils.escapeHtml('<b>"Tom & Jerry\'s"</b>'), '&lt;b&gt;&quot;Tom &amp; Jerry&#39;s&quot;&lt;/b&gt;');
  });

  it('escapeHtml returns empty string for falsy input', () => {
    assertEqual(Odin.Utils.escapeHtml(''), '');
    assertEqual(Odin.Utils.escapeHtml(null), '');
    assertEqual(Odin.Utils.escapeHtml(undefined), '');
  });
});

describe('Odin.Storage', () => {
  it('set and get a string value', () => {
    Odin.Storage.set('test_key', 'hello');
    assertEqual(Odin.Storage.get('test_key'), 'hello');
  });

  it('get returns fallback for missing key', () => {
    assertEqual(Odin.Storage.get('nonexistent', 'default'), 'default');
  });

  it('set and get object value via JSON', () => {
    Odin.Storage.set('obj_key', { a: 1, b: [2, 3] });
    assertDeepEqual(Odin.Storage.get('obj_key'), { a: 1, b: [2, 3] });
  });

  it('remove deletes a key', () => {
    Odin.Storage.set('rm_key', 'value');
    Odin.Storage.remove('rm_key');
    assertEqual(Odin.Storage.get('rm_key', 'gone'), 'gone');
  });
});

describe('Odin.Regex', () => {
  it('returns empty result for empty pattern', () => {
    const r = Odin.Regex.test('', 'g', 'hello');
    assertEqual(r.matchCount, 0);
    assert(r.error === null);
  });

  it('matches simple pattern', () => {
    const r = Odin.Regex.test('\\d+', 'g', 'abc 123 def 456');
    assertEqual(r.matchCount, 2);
    assertEqual(r.matches[0].fullMatch, '123');
    assertEqual(r.matches[1].fullMatch, '456');
  });

  it('reports error for invalid regex', () => {
    const r = Odin.Regex.test('[invalid', 'g', 'test');
    assert(r.error !== null);
    assertEqual(r.matchCount, 0);
  });

  it('respects case-insensitive flag', () => {
    const r = Odin.Regex.test('hello', 'gi', 'Hello HELLO hello');
    assertEqual(r.matchCount, 3);
  });

  it('generates highlighted HTML', () => {
    const r = Odin.Regex.test('cat', 'g', 'the cat sat');
    assert(r.html.includes('match-highlight'));
    assert(r.html.includes('cat'));
  });

  it('ReDoS protection: timeout on slow patterns', () => {
    // Save original timeout
    const origTimeout = Odin.Regex.TIMEOUT_MS;
    Odin.Regex.TIMEOUT_MS = 50; // very short for testing

    // This pattern + input can cause catastrophic backtracking
    const r = Odin.Regex.test('(a+)+$', 'g', 'a'.repeat(25) + 'b');
    // Should either timeout or complete — we just verify no hang
    assert(r !== undefined, 'Should return a result');

    Odin.Regex.TIMEOUT_MS = origTimeout;
  });

  it('testAsync returns a Promise', () => {
    const result = Odin.Regex.testAsync('\\d+', 'g', '123');
    assert(result instanceof Promise, 'testAsync should return a Promise');
  });
});

describe('Odin.JsonTree', () => {
  const T = Odin.JsonTree;
  const sample = () => ({
    storeId: 'x1',
    icons: ['a', 'b'],
    owner: { name: 'Budi', contact: { email: 'b@x.com', phones: ['081', '021'] } },
    products: [{ id: 1, name: 'A', tags: ['t'] }, { id: 2, name: 'B', stock: 5 }],
    active: true,
    note: null
  });

  it('typeOf distinguishes JSON types', () => {
    assertEqual(T.typeOf(null), 'null');
    assertEqual(T.typeOf([]), 'array');
    assertEqual(T.typeOf({}), 'object');
    assertEqual(T.typeOf('s'), 'string');
    assertEqual(T.typeOf(1), 'number');
    assertEqual(T.typeOf(false), 'boolean');
  });

  it('childCount counts own keys / items', () => {
    assertEqual(T.childCount({ a: 1, b: 2 }), 2);
    assertEqual(T.childCount([1, 2, 3]), 3);
    assertEqual(T.childCount('str'), 0);
    assertEqual(T.childCount(null), 0);
  });

  it('getAt reads nested paths and returns undefined when missing', () => {
    const d = sample();
    assertEqual(T.getAt(d, ['owner', 'contact', 'phones', 1]), '021');
    assertEqual(T.getAt(d, []), d);
    assertEqual(T.getAt(d, ['nope']), undefined);
    assertEqual(T.getAt(d, ['icons', 9]), undefined);
    assertEqual(T.getAt(d, ['icons', 'length']), undefined);
    assertEqual(T.getAt(d, ['storeId', 'x']), undefined);
  });

  it('setAt replaces existing values only', () => {
    const d = sample();
    T.setAt(d, ['owner', 'name'], 'Siti');
    assertEqual(d.owner.name, 'Siti');
    T.setAt(d, ['icons', 0], 'z');
    assertEqual(d.icons[0], 'z');
    T.setAt(d, ['missing'], 1);
    assert(!('missing' in d));
    assertEqual(T.setAt(d, [], 5), 5);
  });

  it('deleteAt removes keys and splices array items', () => {
    const d = sample();
    T.deleteAt(d, ['owner', 'name']);
    assert(!('name' in d.owner));
    T.deleteAt(d, ['icons', 0]);
    assertDeepEqual(d.icons, ['b']);
    assertEqual(T.deleteAt(d, []), d);
  });

  it('addKey makes keys unique and blocks __proto__', () => {
    const o = { a: 1 };
    assertEqual(T.addKey(o, 'a', 2), 'a_2');
    assertEqual(T.addKey(o, '', 3), 'newKey');
    assertEqual(T.addKey(o, '__proto__', 4), 'proto');
    assertEqual(Object.getPrototypeOf(o), Object.prototype);
  });

  it('addItem appends and returns the index', () => {
    const a = [1];
    assertEqual(T.addItem(a, 2), 1);
    assertDeepEqual(a, [1, 2]);
  });

  it('pathToString renders dot / index / quoted segments', () => {
    assertEqual(T.pathToString([]), 'root');
    assertEqual(T.pathToString(['owner', 'phones', 0]), 'root.owner.phones[0]');
    assertEqual(T.pathToString(['a b', 'c']), 'root["a b"].c');
  });

  it('flatten lists every node with depth and type', () => {
    const rows = T.flatten(sample(), {}, '');
    assertEqual(rows[0].label, 'root');
    assertEqual(rows[0].count, 6);
    const phones = rows.filter(r => r.label === 'phones')[0];
    assertEqual(phones.depth, 3);
    assertEqual(phones.type, 'array');
    assertEqual(phones.count, 2);
    assert(rows.some(r => r.label === '[1]' && r.depth === 4));
  });

  it('flatten hides children of collapsed nodes', () => {
    const d = sample();
    const collapsed = {};
    collapsed[T.pathKey(['owner'])] = true;
    const rows = T.flatten(d, collapsed, '');
    assert(rows.some(r => r.label === 'owner' && r.expanded === false));
    assert(!rows.some(r => r.label === 'contact'));
  });

  it('sameRows ignores values the sidebar does not show', () => {
    const d = sample();
    const before = T.flatten(d, {}, '');
    d.storeId = 'x2';
    assert(T.sameRows(before, T.flatten(d, {}, '')));
  });

  it('sameRows sees key, type, count and collapse changes', () => {
    const before = T.flatten(sample(), {}, '');
    const changed = (edit, collapsed = {}) => {
      const d = sample();
      edit(d);
      return !T.sameRows(before, T.flatten(d, collapsed, ''));
    };
    assert(changed(d => { d.extra = 1; }), 'added key');
    assert(changed(d => { d.storeId = 5; }), 'type');
    assert(changed(d => { d.icons[0] = []; }), 'leaf to container');
    assert(changed(d => { delete d.owner.name; d.owner.nick = 'Budi'; }), 'renamed key');
    assert(changed(() => {}, { [T.pathKey(['owner'])]: true }), 'collapsed');
  });

  it('flatten filter keeps matches and their ancestors', () => {
    const rows = T.flatten(sample(), {}, 'phones');
    const labels = rows.map(r => r.label);
    assertDeepEqual(labels.slice(0, 4), ['root', 'owner', 'contact', 'phones']);
    assert(!labels.includes('storeId'));
  });

  it('flatten caps the number of rows', () => {
    const big = [];
    for (let i = 0; i < T.MAX_ROWS + 50; i++) big.push(i);
    const rows = T.flatten(big, {}, '');
    assertEqual(rows.length, T.MAX_ROWS);
    assertEqual(rows.truncated, true);
  });

  it('containerKeys lists non-root containers with children', () => {
    const keys = T.containerKeys(sample());
    assert(keys[T.pathKey(['owner'])]);
    assert(keys[T.pathKey(['owner', 'contact', 'phones'])]);
    assert(!keys['[]']);
    assert(!keys[T.pathKey(['storeId'])]);
  });

  it('fields classifies value / boolean / chips / container', () => {
    const f = T.fields(sample(), 0, 0, true);
    const by = {};
    for (let i = 0; i < f.length; i++) by[f[i].key] = f[i];
    assertEqual(by.storeId.kind, 'value');
    assertEqual(by.active.kind, 'boolean');
    assertEqual(by.note.kind, 'value');
    assertEqual(by.note.text, 'null');
    assertEqual(by.icons.kind, 'chips');
    assertEqual(by.icons.items.length, 2);
    assertEqual(by.owner.kind, 'container');
    assertEqual(by.owner.children.length, 2);
    assertEqual(by.products.kind, 'container');
    assertEqual(by.products.children, null);
  });

  it('fields paginates', () => {
    const arr = [];
    for (let i = 0; i < 120; i++) arr.push(i);
    const page = T.fields(arr, 100, 50, false);
    assertEqual(page.length, 20);
    assertEqual(page[0].key, 100);
    assertEqual(T.fields({ a: 1, b: 2, c: 3 }, 1, 1, false)[0].key, 'b');
  });

  it('tableModel builds columns from an array of objects', () => {
    const t = T.tableModel(sample().products, 0, 50);
    assertEqual(t.kind, 'objects');
    assertDeepEqual(t.columns, ['id', 'name', 'tags', 'stock']);
    assertEqual(t.rows.length, 2);
    assertEqual(t.rows[0].cells[2].kind, 'chips');
    assertEqual(t.rows[0].cells[3].kind, 'missing');
    assertEqual(t.rows[1].cells[3].text, '5');
  });

  it('tableModel falls back to key/value for objects and mixed arrays', () => {
    const t = T.tableModel({ a: 1, b: { c: 2 } }, 0, 50);
    assertEqual(t.kind, 'keyvalue');
    assertEqual(t.rows[1].cell.kind, 'container');
    assertEqual(T.tableModel([1, { a: 1 }], 0, 50).kind, 'keyvalue');
    assertEqual(T.tableModel([], 0, 50).kind, 'empty');
    assertEqual(T.tableModel('x', 0, 50).kind, 'empty');
  });

  it('templateRow copies keys with default values', () => {
    assertDeepEqual(T.templateRow(sample().products), { id: 0, name: '', tags: [] });
    assertDeepEqual(T.templateRow([]), {});
  });

  it('coerce parses text per type without throwing', () => {
    assertDeepEqual(T.coerce('12.5', 'number'), { ok: true, value: 12.5 });
    assertEqual(T.coerce('abc', 'number').ok, false);
    assertEqual(T.coerce('', 'number').ok, false);
    assertEqual(T.coerce('Infinity', 'number').ok, false);
    assertDeepEqual(T.coerce('TRUE', 'boolean'), { ok: true, value: true });
    assertEqual(T.coerce('yes', 'boolean').ok, false);
    assertDeepEqual(T.coerce('null', 'null'), { ok: true, value: null });
    assertDeepEqual(T.coerce('hi', 'null'), { ok: true, value: 'hi' });
    assertDeepEqual(T.coerce(' keep ', 'string'), { ok: true, value: ' keep ' });
  });

  it('convertType converts between types', () => {
    assertEqual(T.convertType('42', 'number'), 42);
    assertEqual(T.convertType('abc', 'number'), 0);
    assertEqual(T.convertType(3, 'string'), '3');
    assertEqual(T.convertType(null, 'string'), '');
    assertEqual(T.convertType('true', 'boolean'), true);
    assertEqual(T.convertType(0, 'boolean'), false);
    assertEqual(T.convertType('x', 'null'), null);
    assertDeepEqual(T.convertType('x', 'object'), {});
    assertDeepEqual(T.convertType(1, 'array'), []);
    assertEqual(T.convertType({ a: 1 }, 'string'), '{"a":1}');
  });
});

describe('Odin.Utils.sanitizePrismHtml', () => {
  const S = (h) => Odin.Utils.sanitizePrismHtml(h);

  it('keeps Prism token spans', () => {
    const h = '<span class="token punctuation">{</span>';
    assertEqual(S(h), h);
  });

  it('escapes raw angle brackets and quotes in text', () => {
    assertEqual(S('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    assertEqual(S("it's"), 'it&#39;s');
  });

  it('does not double-escape entities Prism already encoded', () => {
    const h = '<span class="token string">"a&amp;b &lt;c&gt;"</span>';
    assertEqual(S(h), '<span class="token string">&quot;a&amp;b &lt;c&gt;&quot;</span>');
  });

  it('rejects spans with extra attributes', () => {
    const h = '<span class="token string" onmouseover="x()">t</span>';
    assert(S(h).indexOf('<span class="token string" onmouseover') === -1);
    assert(S(h).indexOf('&lt;span') !== -1);
  });

  it('returns empty string for non-strings', () => {
    assertEqual(S(null), '');
    assertEqual(S(42), '');
  });
});

describe('Odin.JsonFormatter', () => {
  it('beautify formats valid JSON', () => {
    const r = Odin.JsonFormatter.beautify('{"a":1,"b":2}');
    assert(r.error === null);
    assertEqual(r.result, '{\n  "a": 1,\n  "b": 2\n}');
  });

  it('minify compresses JSON', () => {
    const r = Odin.JsonFormatter.minify('{\n  "a": 1,\n  "b": 2\n}');
    assert(r.error === null);
    assertEqual(r.result, '{"a":1,"b":2}');
  });

  it('validate returns valid for correct JSON', () => {
    const r = Odin.JsonFormatter.validate('{"key": "value"}');
    assertEqual(r.valid, true);
    assert(r.error === null);
  });

  it('validate returns invalid for broken JSON', () => {
    const r = Odin.JsonFormatter.validate('{bad json}');
    assertEqual(r.valid, false);
    assert(r.error !== null);
  });

  it('validate returns null for empty input', () => {
    const r = Odin.JsonFormatter.validate('');
    assertEqual(r.valid, null);
  });

  it('error includes line and column info', () => {
    const r = Odin.JsonFormatter.beautify('{\n  "a": 1,\n  bad\n}');
    assert(r.error !== null);
    assert(r.error.message.length > 0);
  });
});

describe('Odin.JsonFormatter error locator', () => {
  const err = (src) => Odin.JsonFormatter.validate(src).error;

  it('pinpoints a non-breaking space (invisible copy-paste char)', () => {
    const src = '{"a": "x",\u00A0\u00A0"b": 1}';
    const e = err(src);
    assertEqual(e.pos, 10);
    assertEqual(e.line, 1);
    assertEqual(e.col, 11);
    assertEqual(e.char.code, 'U+00A0');
    assert(e.fixable);
  });

  it('cleanInvisible makes the pasted JSON valid again', () => {
    const src = '{"a": "x",\u00A0\u00A0"b": 1}';
    const r = Odin.JsonFormatter.cleanInvisible(src);
    assertEqual(r.count, 2);
    assertEqual(Odin.JsonFormatter.validate(r.text).valid, true);
  });

  it('reports trailing comma at the comma itself', () => {
    const e = err('{\n "a": 1,\n "b": 2,\n}');
    assertEqual(e.line, 3);
    assertEqual(e.col, 8);
    assert(/Trailing comma/.test(e.message));
  });

  it('reports a missing comma on the previous value', () => {
    const e = err('{\n "a": 1\n "b": 2\n}');
    assertEqual(e.line, 2);
    assert(/Missing comma/.test(e.message));
  });

  it('flags single quotes, unquoted keys and comments', () => {
    assert(/Single quote/.test(err("{'a':1}").message));
    assert(/not wrapped in double quotes/.test(err('{a:1}').message));
    assert(/Comments/.test(err('{"a":1 // x\n}').message));
  });

  it('points to the unclosed bracket when input ends early', () => {
    const e = err('{"a": [1, 2');
    assert(/never closed/.test(e.message));
  });

  it('curly quotes are fixable only when asked', () => {
    const src = '{\u201Ca\u201D: 1}';
    assertEqual(Odin.JsonFormatter.cleanInvisible(src).count, 0);
    const r = Odin.JsonFormatter.cleanInvisible(src, { smartQuotes: true });
    assertEqual(Odin.JsonFormatter.validate(r.text).valid, true);
  });

  it('diagnose agrees with JSON.parse on mutated inputs', () => {
    const base = '{"a":1,"b":[1,2,{"c":"x\\ny","d":null}],"e":true,"f":-1.5e3}';
    const junk = ['{', '}', '[', ']', ',', ':', '"', "'", ' ', '\\', 'a', '1', '\u00A0', '/'];
    for (let t = 0; t < 3000; t++) {
      let s = base;
      const p = (t * 7919) % (s.length + 1);
      s = t % 2 ? s.slice(0, p) + junk[t % junk.length] + s.slice(p) : s.slice(0, p) + s.slice(p + 1);
      let ok = true;
      try { JSON.parse(s); } catch (e) { ok = false; }
      assertEqual(Odin.JsonFormatter.diagnose(s) === null, ok, 'mismatch for ' + JSON.stringify(s));
    }
  });
});

describe('Odin.DiffChecker (Myers LCS)', () => {
  it('detects identical inputs', () => {
    const r = Odin.DiffChecker.compare('{"a":1}', '{"a":1}', 'json');
    assertEqual(r.equal, true);
    assertEqual(r.stats.added, 0);
    assertEqual(r.stats.removed, 0);
    assertEqual(r.stats.changed, 0);
  });

  it('detects added lines', () => {
    const left = '{\n  "a": 1\n}';
    const right = '{\n  "a": 1,\n  "b": 2\n}';
    const r = Odin.DiffChecker.compare(left, right, 'json');
    assertEqual(r.equal, false);
    assert(r.stats.added > 0 || r.stats.changed > 0, 'Should detect differences');
  });

  it('detects removed lines', () => {
    const left = '{\n  "a": 1,\n  "b": 2\n}';
    const right = '{\n  "a": 1\n}';
    const r = Odin.DiffChecker.compare(left, right, 'json');
    assertEqual(r.equal, false);
    assert(r.stats.removed > 0 || r.stats.changed > 0, 'Should detect differences');
  });

  it('handles key order normalisation', () => {
    const left = '{"b": 2, "a": 1}';
    const right = '{"a": 1, "b": 2}';
    const r = Odin.DiffChecker.compare(left, right, 'json');
    assertEqual(r.equal, true, 'Key order should not matter after normalisation');
  });

  it('detects changes correctly with inserted line', () => {
    // This was the old bug: inserting a line at start caused everything to be "changed"
    const a = 'line1\nline2\nline3';
    const b = 'inserted\nline1\nline2\nline3';
    const diff = Odin.DiffChecker._lineDiff(a, b);
    // With Myers, "inserted" should be detected as an addition, not all lines changing
    const addedLines = diff.lines.filter(l => l.type === 'added');
    assert(addedLines.length >= 1, 'Should detect at least one added line');
    const sameLines = diff.lines.filter(l => l.type === 'same');
    assert(sameLines.length >= 3, 'Original lines should be marked as same');
  });

  it('Myers algorithm returns correct LCS', () => {
    const a = ['A', 'B', 'C', 'D'];
    const b = ['A', 'X', 'B', 'D'];
    const lcs = Odin.DiffChecker._myers(a, b);
    // LCS should include A, B, D
    assert(lcs.length >= 3, `LCS should have at least 3 elements, got ${lcs.length}`);
  });

  it('returns error for empty inputs', () => {
    const r = Odin.DiffChecker.compare('', '{"a":1}', 'json');
    assert(r.error !== null);
  });
});

describe('Odin.PasswordGuard', () => {
  it('generates password of correct length', () => {
    const r = Odin.PasswordGuard.generate(20, { lowercase: true, uppercase: false, numbers: false, symbols: false });
    assertEqual(r.password.length, 20);
  });

  it('generates password with only lowercase when specified', () => {
    const r = Odin.PasswordGuard.generate(100, { lowercase: true, uppercase: false, numbers: false, symbols: false });
    assert(/^[a-z]+$/.test(r.password), 'Should only contain lowercase letters');
  });

  it('generates password with mixed charsets', () => {
    const r = Odin.PasswordGuard.generate(100, { lowercase: true, uppercase: true, numbers: true, symbols: false });
    assert(/[a-z]/.test(r.password), 'Should contain lowercase');
    assert(/[A-Z]/.test(r.password), 'Should contain uppercase');
    assert(/[0-9]/.test(r.password), 'Should contain numbers');
  });

  it('guarantees at least one char from each active set', () => {
    // Run multiple times to verify the guarantee
    for (let i = 0; i < 20; i++) {
      const r = Odin.PasswordGuard.generate(8, { lowercase: true, uppercase: true, numbers: true, symbols: true });
      assert(/[a-z]/.test(r.password), `Run ${i}: Missing lowercase in "${r.password}"`);
      assert(/[A-Z]/.test(r.password), `Run ${i}: Missing uppercase in "${r.password}"`);
      assert(/[0-9]/.test(r.password), `Run ${i}: Missing number in "${r.password}"`);
    }
  });

  it('calculates entropy correctly', () => {
    // 10 chars from pool of 26 → 10 * log2(26) ≈ 47.0
    const e = Odin.PasswordGuard.calcEntropy(10, 26);
    assert(e > 46 && e < 48, `Expected ~47, got ${e}`);
  });

  it('getStrength returns correct labels', () => {
    assertEqual(Odin.PasswordGuard.getStrength(20).label, 'Weak');
    assertEqual(Odin.PasswordGuard.getStrength(30).label, 'Fair');
    assertEqual(Odin.PasswordGuard.getStrength(50).label, 'Good');
    assertEqual(Odin.PasswordGuard.getStrength(70).label, 'Strong');
    assertEqual(Odin.PasswordGuard.getStrength(100).label, 'Fortress');
  });

  it('poolSize is correct', () => {
    const r = Odin.PasswordGuard.generate(8, { lowercase: true, uppercase: true, numbers: false, symbols: false });
    assertEqual(r.poolSize, 52); // 26 + 26
  });
});

describe('Odin.ModelGen — Name Conversion', () => {
  it('toPascalCase converts various formats', () => {
    assertEqual(Odin.ModelGen.toPascalCase('user_name'), 'UserName');
    assertEqual(Odin.ModelGen.toPascalCase('first-name'), 'FirstName');
    assertEqual(Odin.ModelGen.toPascalCase('camelCase'), 'CamelCase');
  });

  it('toCamelCase converts correctly', () => {
    assertEqual(Odin.ModelGen.toCamelCase('user_name'), 'userName');
    assertEqual(Odin.ModelGen.toCamelCase('UserName'), 'userName');
  });

  it('toSnakeCase converts correctly', () => {
    assertEqual(Odin.ModelGen.toSnakeCase('userName'), 'user_name');
    assertEqual(Odin.ModelGen.toSnakeCase('FirstName'), 'first_name');
  });

  it('toClassName handles numbers at start', () => {
    assertEqual(Odin.ModelGen.toClassName('123abc'), 'Item123abc');
  });
});

describe('Odin.ModelGen — Schema Parsing', () => {
  it('detects string type', () => {
    const s = Odin.ModelGen.parseSchema('name', 'hello');
    assertEqual(s.type, 'string');
  });

  it('detects integer type', () => {
    const s = Odin.ModelGen.parseSchema('count', 42);
    assertEqual(s.type, 'int');
  });

  it('detects float type', () => {
    const s = Odin.ModelGen.parseSchema('price', 3.14);
    assertEqual(s.type, 'float');
  });

  it('detects boolean type', () => {
    const s = Odin.ModelGen.parseSchema('active', true);
    assertEqual(s.type, 'bool');
  });

  it('detects datetime type', () => {
    const s = Odin.ModelGen.parseSchema('created', '2024-01-15T10:30:00');
    assertEqual(s.type, 'datetime');
  });

  it('detects nullable type', () => {
    const s = Odin.ModelGen.parseSchema('data', null);
    assertEqual(s.type, 'nullable');
  });

  it('detects array of primitives', () => {
    const s = Odin.ModelGen.parseSchema('tags', ['a', 'b', 'c']);
    assertEqual(s.isArray, true);
    assertEqual(s.type, 'string');
  });

  it('detects array of objects', () => {
    const classes = [];
    const s = Odin.ModelGen.parseSchema('items', [{ id: 1 }], classes);
    assertEqual(s.isArray, true);
    assertEqual(s.type, 'object');
    assert(classes.length > 0, 'Should generate a class for array items');
  });

  it('merges heterogeneous array objects', () => {
    const classes = [];
    const s = Odin.ModelGen.parseSchema('users', [
      { id: 1, name: 'A' },
      { id: 2, email: 'b@b.com' },
      { id: 3, name: 'C', phone: '123' }
    ], classes);
    assertEqual(s.type, 'object');
    const cls = classes.find(c => c.name === 'Users');
    assert(cls, 'Should have Users class');
    const propNames = cls.properties.map(p => p.originalKey);
    assert(propNames.includes('id'), 'Should have id');
    assert(propNames.includes('name'), 'Should have name');
    assert(propNames.includes('email'), 'Should have email');
    assert(propNames.includes('phone'), 'Should have phone');
  });
});

describe('Odin.ModelGen — Code Generation', () => {
  it('generates C# code', () => {
    const r = Odin.ModelGen.generateAll('{"name":"John","age":30}');
    assert(r.error === null);
    assert(r.csharp.includes('public class Root'));
    assert(r.csharp.includes('string'));
    assert(r.csharp.includes('int'));
  });

  it('generates Go code', () => {
    const r = Odin.ModelGen.generateAll('{"name":"John"}');
    assert(r.go.includes('type Root struct'));
    assert(r.go.includes('json:"name"'));
  });

  it('generates Python code', () => {
    const r = Odin.ModelGen.generateAll('{"user_name":"John"}');
    assert(r.python.includes('@dataclass'));
    assert(r.python.includes('class Root'));
  });

  it('generates PHP code', () => {
    const r = Odin.ModelGen.generateAll('{"name":"John"}');
    assert(r.php.includes('<?php'));
    assert(r.php.includes('class Root'));
  });

  it('handles nested objects', () => {
    const r = Odin.ModelGen.generateAll('{"address":{"street":"Main St","city":"NYC"}}');
    assert(r.csharp.includes('public class Address'), 'Should generate Address class');
    assert(r.csharp.includes('public class Root'), 'Should generate Root class');
  });

  it('handles array of objects', () => {
    const r = Odin.ModelGen.generateAll('[{"id":1,"name":"A"},{"id":2,"name":"B","extra":"C"}]');
    assert(r.error === null);
    assert(r.csharp.includes('public class Root'));
    // Should have "extra" field from second object thanks to merge
    assert(r.csharp.includes('Extra'), 'Merged array should include Extra from second element');
  });

  it('returns error for invalid JSON', () => {
    const r = Odin.ModelGen.generateAll('{bad json}');
    assert(r.error !== null);
  });

  it('PHP no trailing comma on last parameter', () => {
    const r = Odin.ModelGen.generateAll('{"name":"John","age":30}');
    const lines = r.php.split('\n');
    // Find the line before ') {}'
    const closingIdx = lines.findIndex(l => l.trim() === ') {}');
    if (closingIdx > 0) {
      const lastParam = lines[closingIdx - 1].trimEnd();
      assert(!lastParam.endsWith(','), `Last PHP param should not end with comma: "${lastParam}"`);
    }
  });
});

describe('Odin.Pomodoro', () => {
  it('formatTime formats seconds correctly', () => {
    assertEqual(Odin.Pomodoro.formatTime(0), '00:00');
    assertEqual(Odin.Pomodoro.formatTime(90), '01:30');
    assertEqual(Odin.Pomodoro.formatTime(1500), '25:00');
  });

  it('MODES returns dynamic durations', () => {
    const modes = Odin.Pomodoro.MODES;
    assert(modes.focus.duration > 0);
    assert(modes.short.duration > 0);
    assert(modes.long.duration > 0);
  });

  it('custom durations persist and load', () => {
    const custom = { focus: 30 * 60, short: 10 * 60, long: 20 * 60 };
    Odin.Pomodoro.saveCustomDurations(custom);
    const loaded = Odin.Pomodoro.loadCustomDurations();
    assertEqual(loaded.focus, 30 * 60);
    assertEqual(loaded.short, 10 * 60);
    assertEqual(loaded.long, 20 * 60);
  });

  it('custom durations are clamped to limits', () => {
    Odin.Pomodoro.saveCustomDurations({ focus: -100, short: 999999, long: 0 });
    const loaded = Odin.Pomodoro.loadCustomDurations();
    assert(loaded.focus >= Odin.Pomodoro.LIMITS.min * 60, 'Focus should be >= min');
    assert(loaded.short <= Odin.Pomodoro.LIMITS.max * 60, 'Short should be <= max');
    assert(loaded.long >= Odin.Pomodoro.LIMITS.min * 60, 'Long should be >= min');
  });

  it('getModes uses custom durations', () => {
    const custom = { focus: 45 * 60, short: 10 * 60, long: 20 * 60 };
    const modes = Odin.Pomodoro.getModes(custom);
    assertEqual(modes.focus.duration, 45 * 60);
    assertEqual(modes.focus.label, 'Focus');
  });

  it('getDailySessions returns 0 for fresh state', () => {
    localStorage.removeItem('odin_pomo_sessions');
    assertEqual(Odin.Pomodoro.getDailySessions(), 0);
  });

  it('incrementDailySessions increments count', () => {
    localStorage.removeItem('odin_pomo_sessions');
    assertEqual(Odin.Pomodoro.incrementDailySessions(), 1);
    assertEqual(Odin.Pomodoro.incrementDailySessions(), 2);
    assertEqual(Odin.Pomodoro.getDailySessions(), 2);
  });

  it('session log CRUD', () => {
    localStorage.removeItem(Odin.Pomodoro.LOG_KEY);
    const entry = { id: 'test1', todo: 'Test', actual: 'Done', mode: 'focus', duration: 1500, startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
    Odin.Pomodoro.addSessionEntry(entry);
    const log = Odin.Pomodoro.getTodayLog();
    assertEqual(log.length, 1);
    assertEqual(log[0].id, 'test1');

    Odin.Pomodoro.deleteSessionEntry('test1');
    assertEqual(Odin.Pomodoro.getTodayLog().length, 0);
  });

  it('cleanupOldLogs removes entries older than 30 days', () => {
    localStorage.removeItem(Odin.Pomodoro.LOG_KEY);
    const oldDate = '2020-01-15';
    const today = Odin.Pomodoro.todayKey();
    const log = {
      [oldDate]: [{ id: 'old', mode: 'focus', duration: 1500 }],
      [today]: [{ id: 'new', mode: 'focus', duration: 1500 }]
    };
    Odin.Pomodoro.saveLog(log);
    Odin.Pomodoro.cleanupOldLogs();

    const cleaned = Odin.Pomodoro.loadLog();
    assert(cleaned[oldDate] === undefined, 'Old entry should be removed');
    assert(cleaned[today] !== undefined, 'Today entry should remain');
  });

  it('exportTodayMarkdown returns null for empty log', () => {
    localStorage.removeItem(Odin.Pomodoro.LOG_KEY);
    assertEqual(Odin.Pomodoro.exportTodayMarkdown(), null);
  });

  it('exportTodayMarkdown returns markdown string', () => {
    localStorage.removeItem(Odin.Pomodoro.LOG_KEY);
    Odin.Pomodoro.addSessionEntry({ id: 'md1', todo: 'Write tests', actual: 'Done', mode: 'focus', duration: 1500, startedAt: new Date().toISOString(), completedAt: new Date().toISOString() });
    const md = Odin.Pomodoro.exportTodayMarkdown();
    assert(md !== null);
    assert(md.includes('Pomodoro Session Log'));
    assert(md.includes('Write tests'));
  });
});

// ================================================================
//  Odin.JWT
// ================================================================
describe('Odin.JWT', () => {
  const sampleJWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

  it('decodes a valid JWT into header, payload, signature', () => {
    const result = Odin.JWT.decode(sampleJWT);
    assertEqual(result.header.alg, 'HS256');
    assertEqual(result.header.typ, 'JWT');
    assertEqual(result.payload.sub, '1234567890');
    assertEqual(result.payload.name, 'John Doe');
    assertEqual(result.payload.iat, 1516239022);
    assert(typeof result.signature === 'string');
    assert(result.signature.length > 0);
  });

  it('throws on empty token', () => {
    let threw = false;
    try { Odin.JWT.decode(''); } catch (_) { threw = true; }
    assert(threw);
  });

  it('throws on token with wrong number of parts', () => {
    let threw = false;
    try { Odin.JWT.decode('abc.def'); } catch (e) { threw = e.message.includes('3 parts'); }
    assert(threw);
  });

  it('isExpired returns true for past timestamp', () => {
    assert(Odin.JWT.isExpired({ exp: 1000000000 }) === true);
  });

  it('isExpired returns false for far future timestamp', () => {
    assert(Odin.JWT.isExpired({ exp: 9999999999 }) === false);
  });

  it('isExpired returns null when no exp claim', () => {
    assert(Odin.JWT.isExpired({ sub: '123' }) === null);
  });

  it('formatTimestamp converts unix timestamp', () => {
    const ts = Odin.JWT.formatTimestamp(1516239022);
    assert(ts !== null);
    assert(ts.includes('2018'));
  });

  it('standardClaims has known keys', () => {
    assert(Odin.JWT.standardClaims.iss === 'Issuer');
    assert(Odin.JWT.standardClaims.exp === 'Expiration Time');
  });
});

// ================================================================
//  Odin.CaseConverter
// ================================================================
describe('Odin.CaseConverter', () => {
  it('toUpperCase converts correctly', () => {
    assertEqual(Odin.CaseConverter.toUpperCase('hello world'), 'HELLO WORLD');
  });

  it('toLowerCase converts correctly', () => {
    assertEqual(Odin.CaseConverter.toLowerCase('Hello WORLD'), 'hello world');
  });

  it('toCamelCase converts multi-word string', () => {
    assertEqual(Odin.CaseConverter.toCamelCase('hello world test'), 'helloWorldTest');
  });

  it('toCamelCase handles snake_case input', () => {
    assertEqual(Odin.CaseConverter.toCamelCase('my_variable_name'), 'myVariableName');
  });

  it('toPascalCase converts correctly', () => {
    assertEqual(Odin.CaseConverter.toPascalCase('hello world'), 'HelloWorld');
  });

  it('toPascalCase handles kebab-case input', () => {
    assertEqual(Odin.CaseConverter.toPascalCase('my-component-name'), 'MyComponentName');
  });

  it('toSnakeCase converts correctly', () => {
    assertEqual(Odin.CaseConverter.toSnakeCase('Hello World'), 'hello_world');
  });

  it('toSnakeCase handles camelCase input', () => {
    assertEqual(Odin.CaseConverter.toSnakeCase('myVariableName'), 'my_variable_name');
  });

  it('toKebabCase converts correctly', () => {
    assertEqual(Odin.CaseConverter.toKebabCase('Hello World'), 'hello-world');
  });

  it('toTitleCase capitalizes first letter of each word', () => {
    assertEqual(Odin.CaseConverter.toTitleCase('hello world test'), 'Hello World Test');
  });

  it('convert dispatch works for all modes', () => {
    assertEqual(Odin.CaseConverter.convert('hello', 'upper'), 'HELLO');
    assertEqual(Odin.CaseConverter.convert('HELLO', 'lower'), 'hello');
    assertEqual(Odin.CaseConverter.convert('hello world', 'camel'), 'helloWorld');
    assertEqual(Odin.CaseConverter.convert('hello world', 'pascal'), 'HelloWorld');
    assertEqual(Odin.CaseConverter.convert('hello world', 'snake'), 'hello_world');
    assertEqual(Odin.CaseConverter.convert('hello world', 'kebab'), 'hello-world');
  });

  it('handles empty string', () => {
    assertEqual(Odin.CaseConverter.toUpperCase(''), '');
    assertEqual(Odin.CaseConverter.toCamelCase(''), '');
    assertEqual(Odin.CaseConverter.toSnakeCase(''), '');
  });
});

// ================================================================
//  Odin.Base64
// ================================================================
describe('Odin.Base64', () => {
  it('encodeText encodes ASCII correctly', () => {
    assertEqual(Odin.Base64.encodeText('Hello'), 'SGVsbG8=');
  });

  it('decodeText decodes correctly', () => {
    assertEqual(Odin.Base64.decodeText('SGVsbG8='), 'Hello');
  });

  it('roundtrip encode/decode preserves text', () => {
    const input = 'The quick brown fox jumps over the lazy dog!';
    assertEqual(Odin.Base64.decodeText(Odin.Base64.encodeText(input)), input);
  });

  it('encodeText handles Unicode', () => {
    const input = 'Hello 🌍 Ñoño';
    const encoded = Odin.Base64.encodeText(input);
    const decoded = Odin.Base64.decodeText(encoded);
    assertEqual(decoded, input);
  });

  it('encodeText handles empty string', () => {
    assertEqual(Odin.Base64.encodeText(''), '');
  });

  it('decodeText throws on invalid base64', () => {
    let threw = false;
    try { Odin.Base64.decodeText('!!!invalid!!!'); } catch (_) { threw = true; }
    assert(threw);
  });

  it('encodeArrayBuffer works with simple data', () => {
    const buf = new Uint8Array([72, 101, 108, 108, 111]).buffer;
    assertEqual(Odin.Base64.encodeArrayBuffer(buf), 'SGVsbG8=');
  });

  it('detectMime identifies PNG', () => {
    // PNG magic bytes: 89 50 4E 47
    const pngB64 = btoa(String.fromCharCode(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0, 0, 0, 0, 0));
    assertEqual(Odin.Base64.detectMime(pngB64), 'image/png');
  });

  it('detectMime identifies JPEG', () => {
    const jpegB64 = btoa(String.fromCharCode(0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0));
    assertEqual(Odin.Base64.detectMime(jpegB64), 'image/jpeg');
  });

  it('detectMime returns octet-stream for unknown', () => {
    assertEqual(Odin.Base64.detectMime('AAAA'), 'application/octet-stream');
  });
});

// ================================================================
//  Odin.FlexGridPlayground
// ================================================================
describe('Odin.FlexGridPlayground', () => {
  it('getFlexCSS generates valid CSS', () => {
    const css = Odin.FlexGridPlayground.getFlexCSS({
      direction: 'row',
      justifyContent: 'center',
      alignItems: 'stretch',
      flexWrap: 'nowrap',
      gap: '10'
    });
    assert(css.includes('display: flex'));
    assert(css.includes('justify-content: center'));
    assert(css.includes('gap: 10px'));
  });

  it('getFlexCSS omits default values', () => {
    const css = Odin.FlexGridPlayground.getFlexCSS({
      direction: 'row',
      justifyContent: 'flex-start',
      alignItems: 'stretch',
      flexWrap: 'nowrap',
      gap: '0'
    });
    assert(css.includes('display: flex'));
    assert(!css.includes('flex-direction'));
    assert(!css.includes('justify-content'));
    assert(!css.includes('align-items'));
    assert(!css.includes('flex-wrap'));
    assert(!css.includes('gap'));
  });

  it('getGridCSS generates valid CSS', () => {
    const css = Odin.FlexGridPlayground.getGridCSS({
      columns: '1fr 1fr 1fr',
      rows: 'auto',
      justifyItems: 'center',
      alignItems: 'stretch',
      gap: '20'
    });
    assert(css.includes('display: grid'));
    assert(css.includes('grid-template-columns: 1fr 1fr 1fr'));
    assert(css.includes('justify-items: center'));
    assert(css.includes('gap: 20px'));
  });

  it('getGridCSS omits default row value', () => {
    const css = Odin.FlexGridPlayground.getGridCSS({
      columns: '1fr',
      rows: 'auto',
      justifyItems: 'stretch',
      alignItems: 'stretch',
      gap: '0'
    });
    assert(!css.includes('grid-template-rows'));
    assert(!css.includes('justify-items'));
  });
});

async function asyncIt(name, fn) {
  try {
    await fn();
    _passed++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (e) {
    _failed++;
    console.log(`  \x1b[31m✗ ${name}\x1b[0m\n    ${e.message}`);
  }
}

// ================================================================
//  Odin.KeyPair (async, needs the real Web Crypto)
// ================================================================
async function keyPairTests() {
  const nodeCrypto = require('crypto');
  Object.defineProperty(globalThis, 'crypto', { value: nodeCrypto.webcrypto, configurable: true, writable: true });

  console.log('\n\x1b[1m▶ Odin.KeyPair\x1b[0m');
  // Sign with the private key, verify with the public key.
  const roundTrip = (keys, digest) => {
    const data = Buffer.from('odin');
    const signature = nodeCrypto.sign(digest, data, keys.private);
    assert(nodeCrypto.verify(digest, data, keys.public, signature));
  };

  for (const [type, digest] of [['ed25519', null], ['rsa-2048', 'sha256'], ['ecdsa-p256', 'sha256'], ['rsa-4096', 'sha256']]) {
    await asyncIt(`${type} PEM keys form a working pair`, async () => {
      const result = await Odin.KeyPair.generate(type);
      assert(result.keys.pem.public.startsWith('-----BEGIN PUBLIC KEY-----\n'));
      assert(result.keys.pem.private.startsWith('-----BEGIN PRIVATE KEY-----\n'));
      roundTrip(result.keys.pem, digest);
    });
  }

  await asyncIt('JWK output drops key_ops and ext', async () => {
    const result = await Odin.KeyPair.generate('ecdsa-p256');
    const jwk = JSON.parse(result.keys.jwk.private);
    assert(jwk.d && !('key_ops' in jwk) && !('ext' in jwk));
  });

  await asyncIt('ed25519 includes OpenSSH keys and fingerprint', async () => {
    const result = await Odin.KeyPair.generate('ed25519', 'me@host\nsecond line');
    assert(result.keys.openssh.public.startsWith('ssh-ed25519 AAAA'));
    assert(result.keys.openssh.public.endsWith(' me@host second line\n'));
    assert(result.keys.openssh.private.startsWith('-----BEGIN OPENSSH PRIVATE KEY-----\n'));
    assert(/^SHA256:[A-Za-z0-9+/]{43}$/.test(result.fingerprint));
  });

  await asyncIt('RSA has no OpenSSH format', async () => {
    const result = await Odin.KeyPair.generate('rsa-2048');
    assert(!result.keys.openssh);
  });

  await asyncIt('unknown key type is rejected', async () => {
    let message = '';
    try { await Odin.KeyPair.generate('dsa'); } catch (e) { message = e.message; }
    assert(message.includes('Unknown key type'));
  });

  await asyncIt('production command matches the selected type', async () => {
    assert(Odin.KeyPair.productionCommand('ed25519', 'openssh').startsWith('ssh-keygen -t ed25519'));
    assert(Odin.KeyPair.productionCommand('ed25519', 'pem').includes('-algorithm ed25519'));
    assert(Odin.KeyPair.productionCommand('rsa-4096', 'pem').includes('rsa_keygen_bits:4096'));
    assert(Odin.KeyPair.productionCommand('ecdsa-p256', 'jwk').includes('ec_paramgen_curve:P-256'));
  });
}

// ================================================================
//  Odin.JWT.sign (async, verified with Node's own crypto)
// ================================================================
async function jwtSignTests() {
  const nodeCrypto = require('crypto');
  console.log('\n\x1b[1m▶ Odin.JWT.sign\x1b[0m');

  const pem = { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } };
  const rsa = nodeCrypto.generateKeyPairSync('rsa', { modulusLength: 2048, ...pem });
  const ec = nodeCrypto.generateKeyPairSync('ec', { namedCurve: 'P-256', ...pem });

  const parts = (token) => token.split('.');
  const json = (part) => JSON.parse(Buffer.from(part, 'base64url').toString());
  const secret = 'k'.repeat(32);
  const hs = (extra = {}) => Odin.JWT.sign({ alg: 'HS256', header: '', payload: '{"sub":"1"}', key: secret, ...extra });
  const rejects = async (options, pattern) => {
    try { await hs(options); } catch (e) { assert(pattern.test(e.message), 'unexpected message: ' + e.message); return; }
    throw new Error('expected an error matching ' + pattern);
  };

  await asyncIt('HS256 matches Node HMAC and keeps Unicode intact', async () => {
    const { token, warning } = await hs({ payload: '{ "name": "Frejá ⚡" }' });
    const [h, p, sig] = parts(token);
    assertDeepEqual(json(h), { alg: 'HS256', typ: 'JWT' });
    assertEqual(json(p).name, 'Frejá ⚡');
    assertEqual(sig, nodeCrypto.createHmac('sha256', secret).update(h + '.' + p).digest('base64url'));
    assertEqual(warning, '');
  });

  await asyncIt('RS256 verifies with the public key', async () => {
    const [h, p, sig] = parts((await hs({ alg: 'RS256', key: rsa.privateKey })).token);
    assertEqual(json(h).alg, 'RS256');
    assert(nodeCrypto.verify('sha256', Buffer.from(h + '.' + p), rsa.publicKey, Buffer.from(sig, 'base64url')));
  });

  await asyncIt('ES256 verifies with a 64-byte JOSE signature', async () => {
    const [h, p, sig] = parts((await hs({ alg: 'ES256', key: ec.privateKey })).token);
    const signature = Buffer.from(sig, 'base64url');
    assertEqual(signature.length, 64);
    assert(nodeCrypto.verify('sha256', Buffer.from(h + '.' + p), { key: ec.publicKey, dsaEncoding: 'ieee-p1363' }, signature));
  });

  await asyncIt('signs the payload as written, without rounding or reordering', async () => {
    const { token } = await hs({ payload: '{\n  "id": 12345678901234567890,\n  "2": "a  b \\" c",\n  "1": 1.50\n}' });
    assertEqual(Buffer.from(parts(token)[1], 'base64url').toString(), '{"id":12345678901234567890,"2":"a  b \\" c","1":1.50}');
  });

  await asyncIt('keeps extra header fields; the chosen algorithm wins', async () => {
    const { token } = await hs({ header: '{"alg":"none","kid":"key-1"}' });
    assertDeepEqual(json(parts(token)[0]), { alg: 'HS256', typ: 'JWT', kid: 'key-1' });
  });

  await asyncIt('rejects header or payload that is not a JSON object', async () => {
    await rejects({ payload: '{bad' }, /Payload is not valid JSON/);
    await rejects({ payload: '[1]' }, /Payload must be a JSON object/);
    await rejects({ header: '"x"' }, /Header must be a JSON object/);
  });

  await asyncIt('explains what is wrong with the key', async () => {
    await rejects({ key: '' }, /Enter a secret/);
    await rejects({ alg: 'RS256', key: '' }, /Paste a private key/);
    await rejects({ alg: 'RS256', key: 'not a pem' }, /PEM/);
    await rejects({ alg: 'RS256', key: rsa.publicKey }, /public key/);
    await rejects({ alg: 'RS256', key: '-----BEGIN RSA PRIVATE KEY-----\nAA==\n-----END RSA PRIVATE KEY-----' }, /openssl pkcs8 -topk8/);
    await rejects({ alg: 'RS256', key: '-----BEGIN ENCRYPTED PRIVATE KEY-----\nAA==\n-----END ENCRYPTED PRIVATE KEY-----' }, /passphrase/);
    await rejects({ alg: 'RS256', key: ec.privateKey }, /RS256 needs an RSA/);
    await rejects({ alg: 'ES256', key: rsa.privateKey }, /ES256 needs an EC P-256/);
    await rejects({ alg: 'none' }, /Unsupported algorithm/);
  });

  await asyncIt('accepts a PEM pasted with literal \\n sequences', async () => {
    const oneLine = ec.privateKey.trim().replace(/\n/g, '\\n');
    assertEqual(parts((await hs({ alg: 'ES256', key: oneLine })).token).length, 3);
  });

  await asyncIt('warns about keys below the RFC 7518 minimum size', async () => {
    assert(/32 bytes/.test((await hs({ key: 'short' })).warning));
    const small = nodeCrypto.generateKeyPairSync('rsa', { modulusLength: 1024, ...pem });
    assert(/2048/.test((await hs({ alg: 'RS256', key: small.privateKey })).warning));
  });
}

// ================================================================
//  Odin.Signature (async, verified with Node's own crypto)
// ================================================================
async function signatureTests() {
  const nodeCrypto = require('crypto');
  console.log('\n\x1b[1m▶ Odin.Signature\x1b[0m');

  const pem = { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } };
  const rsa = nodeCrypto.generateKeyPairSync('rsa', { modulusLength: 2048, ...pem });
  const ec = nodeCrypto.generateKeyPairSync('ec', { namedCurve: 'P-256', ...pem });
  const ed = nodeCrypto.generateKeyPairSync('ed25519', pem);
  const pkcs1 = nodeCrypto.createPrivateKey(rsa.privateKey).export({ type: 'pkcs1', format: 'pem' });
  const bare = (text) => text.replace(/-----[^-]+-----|\s+/g, '');

  const S = () => Odin.Signature;
  const params = (object) => Object.entries(object).map(([name, value]) => ({ name, value }));
  const build = (template, object = {}) => S().buildString(template, params(object));
  const sign = (options) => S().sign({ algorithm: 'rsa-sha256', template: '{a}|{b}', params: params({ a: 'x', b: 'y' }), key: rsa.privateKey, encoding: 'base64', ...options });
  const rejects = async (promise, pattern) => {
    try { await promise; } catch (e) { assert(pattern.test(e.message), 'unexpected message: ' + e.message); return; }
    throw new Error('expected an error matching ' + pattern);
  };

  await asyncIt('joins parameters exactly as the template says', async () => {
    const { text } = await build('{X-CLIENT-KEY}|{ X-TIMESTAMP }\n:{X-CLIENT-KEY}', { 'X-CLIENT-KEY': 'abc', 'X-TIMESTAMP': '{X-CLIENT-KEY}' });
    assertEqual(text, 'abc|{X-CLIENT-KEY}\n:abc');
  });

  await asyncIt('builds the SNAP body digest: minify then SHA-256 hex', async () => {
    const body = '{\n  "id": 12345678901234567890,\n  "note": "a  b"\n}';
    const minified = '{"id":12345678901234567890,"note":"a  b"}';
    assertEqual((await build('{body|minify}', { body })).text, minified);
    assertEqual((await build('{body|minify|sha256}', { body })).text, nodeCrypto.createHash('sha256').update(minified).digest('hex'));
    assertEqual((await build('{body|minify|sha256}', { body: '' })).text, nodeCrypto.createHash('sha256').update('').digest('hex'));
  });

  await asyncIt('supports the other transforms', async () => {
    const v = { v: ' Ab & ñ ' };
    assertEqual((await build('{v|trim|upper}', v)).text, 'AB & Ñ');
    assertEqual((await build('{v|trim|lower}', v)).text, 'ab & ñ');
    assertEqual((await build('{v|urlencode}', v)).text, encodeURIComponent(v.v));
    assertEqual((await build('{v|base64}', v)).text, Buffer.from(v.v).toString('base64'));
    assertEqual((await build('{v|sha512}', v)).text, nodeCrypto.createHash('sha512').update(v.v).digest('hex'));
    assertEqual((await build('{v|sha256base64}', v)).text, nodeCrypto.createHash('sha256').update(v.v).digest('base64'));
  });

  await asyncIt('refuses to sign a mistyped template', async () => {
    await rejects(build('{a}|{B}', { a: '1', b: '2' }), /No parameter named "B"/);
    await rejects(build('{a|sha257}', { a: '1' }), /Unknown transform "sha257"/);
    await rejects(build('{a}|{b', { a: '1', b: '2' }), /Unmatched/);
    await rejects(build('{a|minify}', { a: '{oops' }), /"a" is not valid JSON/);
    await rejects(S().buildString('{a}', [{ name: 'a', value: '1' }, { name: 'a', value: '2' }]), /"a" is listed twice/);
    await rejects(build('', {}), /template is empty/);
  });

  await asyncIt('warns about empty, padded and unused parameters', async () => {
    const { warnings } = await build('{a}|{b}', { a: '', b: 'x ', c: '1' });
    assert(warnings.some((w) => /"a" is empty/.test(w)), warnings.join());
    assert(warnings.some((w) => /"b" starts or ends with/.test(w)), warnings.join());
    assert(warnings.some((w) => /"c" is not used/.test(w)), warnings.join());
    assertDeepEqual((await build('{a|trim}', { a: ' x ' })).warnings, []);
  });

  await asyncIt('SHA256withRSA, SHA512withRSA and Ed25519 match Node byte for byte', async () => {
    const data = Buffer.from('x|y');
    const out = await sign({});
    assertEqual(out.stringToSign, 'x|y');
    assertEqual(out.signature, nodeCrypto.sign('sha256', data, rsa.privateKey).toString('base64'));
    assertEqual((await sign({ algorithm: 'rsa-sha512' })).signature, nodeCrypto.sign('sha512', data, rsa.privateKey).toString('base64'));
    assertEqual((await sign({ algorithm: 'ed25519', key: ed.privateKey })).signature, nodeCrypto.sign(null, data, ed.privateKey).toString('base64'));
  });

  await asyncIt('RSA-PSS verifies with a 32-byte salt', async () => {
    const { signature } = await sign({ algorithm: 'rsa-pss-sha256' });
    const key = { key: rsa.publicKey, padding: nodeCrypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 };
    assert(nodeCrypto.verify('sha256', Buffer.from('x|y'), key, Buffer.from(signature, 'base64')));
  });

  await asyncIt('ECDSA is DER by default (Java/OpenSSL) and r||s on request', async () => {
    // Repeated so that values needing DER zero-stripping or padding come up
    for (let i = 0; i < 200; i++) {
      const { signature } = await sign({ algorithm: 'ecdsa-p256', key: ec.privateKey });
      assert(nodeCrypto.verify('sha256', Buffer.from('x|y'), ec.publicKey, Buffer.from(signature, 'base64')), 'run ' + i);
    }
    const raw = Buffer.from((await sign({ algorithm: 'ecdsa-p256-raw', key: ec.privateKey })).signature, 'base64');
    assertEqual(raw.length, 64);
    assert(nodeCrypto.verify('sha256', Buffer.from('x|y'), { key: ec.publicKey, dsaEncoding: 'ieee-p1363' }, raw));
  });

  await asyncIt('HMAC-SHA256 and HMAC-SHA512 match Node', async () => {
    for (const hash of ['sha256', 'sha512']) {
      const { signature } = await sign({ algorithm: 'hmac-' + hash, key: 'secret' });
      assertEqual(signature, nodeCrypto.createHmac(hash, 'secret').update('x|y').digest('base64'));
    }
  });

  await asyncIt('outputs base64, base64url or hex', async () => {
    const expected = nodeCrypto.sign('sha256', Buffer.from('x|y'), rsa.privateKey);
    assertEqual((await sign({ encoding: 'base64url' })).signature, expected.toString('base64url'));
    assertEqual((await sign({ encoding: 'hex' })).signature, expected.toString('hex'));
  });

  await asyncIt('accepts PKCS#1, header-less base64 and literal \\n keys', async () => {
    const expected = (await sign({})).signature;
    for (const key of [pkcs1, bare(rsa.privateKey), bare(pkcs1), rsa.privateKey.trim().replace(/\n/g, '\\n')]) {
      assertEqual((await sign({ key })).signature, expected);
    }
  });

  await asyncIt('explains what is wrong with the key', async () => {
    await rejects(sign({ key: '' }), /Paste a private key/);
    await rejects(sign({ algorithm: 'hmac-sha256', key: '' }), /Enter a secret/);
    await rejects(sign({ key: rsa.publicKey }), /public key/);
    await rejects(sign({ key: '-----BEGIN ENCRYPTED PRIVATE KEY-----\nAA==\n-----END ENCRYPTED PRIVATE KEY-----' }), /passphrase/);
    await rejects(sign({ key: '-----BEGIN OPENSSH PRIVATE KEY-----\nAA==\n-----END OPENSSH PRIVATE KEY-----' }), /openssl pkcs8 -topk8/);
    await rejects(sign({ key: ec.privateKey }), /needs an RSA private key/);
    await rejects(sign({ key: 'hello world!' }), /not a private key/i);
    await rejects(sign({ algorithm: 'md5' }), /Unsupported algorithm/);
  });

  await asyncIt('formats a timestamp as ISO 8601 with the local offset', async () => {
    const date = new Date('2026-12-22T01:02:03.456Z');
    const text = S().timestamp(date);
    assert(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/.test(text), text);
    assertEqual(new Date(text).getTime(), date.getTime() - 456);
  });
}

// ================================================================
//  Summary
// ================================================================
keyPairTests().then(jwtSignTests).then(signatureTests).then(() => {
  console.log('\n' + '='.repeat(50));
  console.log(`\x1b[1mResults: ${_passed} passed, ${_failed} failed\x1b[0m`);
  if (_failed > 0) {
    console.log('\x1b[31mSome tests failed!\x1b[0m');
    process.exit(1);
  } else {
    console.log('\x1b[32mAll tests passed!\x1b[0m');
  }
});
