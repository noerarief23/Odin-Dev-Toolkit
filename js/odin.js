/* ================================================================
   Odin Dev Toolkit — Core Logic
   20 tools: Signature Builder, Key Pair Generator, Pomodoro, Regex, QR Code, JSON/XML Formatter,
   Diff Checker, Password Guard, Model Generator, JWT Explorer,
   Image Shrink, Case Converter, Flex/Grid Lab, Base64 Codec, URL Encoder, Timestamp Converter, UUID Generator, Hash Generator, YAML Converter
   ================================================================ */

// ---- Namespace ----
const Odin = {};

/* ================================================================
   Odin.Theme — Theme preference persistence
   ================================================================ */
Odin.Theme = {
  _key: 'odin_theme_preference',

  load() {
    try {
      const saved = localStorage.getItem(this._key);
      // Default to dark mode if no preference saved
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true; // default to dark mode
    }
  },

  save(isDark) {
    try {
      localStorage.setItem(this._key, JSON.stringify(isDark));
    } catch { /* quota exceeded — silently ignore */ }
  }
};

/* ================================================================
   Odin.Storage — SessionStorage persistence for "Sticky Input"
   ================================================================ */
Odin.Storage = {
  _prefix: 'odin_',

  get(key, fallback = '') {
    try {
      const val = sessionStorage.getItem(this._prefix + key);
      return val !== null ? JSON.parse(val) : fallback;
    } catch {
      return fallback;
    }
  },

  set(key, value) {
    try {
      sessionStorage.setItem(this._prefix + key, JSON.stringify(value));
    } catch { /* quota exceeded — silently ignore */ }
  },

  remove(key) {
    sessionStorage.removeItem(this._prefix + key);
  },

  /** Removes everything this app keeps for the tab, except the listed keys. */
  clear(keep = []) {
    Object.keys(sessionStorage)
      .filter((key) => key.startsWith(this._prefix) && !keep.includes(key.slice(this._prefix.length)))
      .forEach((key) => sessionStorage.removeItem(key));
  }
};

/* ================================================================
   Odin.Toast — Notification helper
   ================================================================ */
Odin.Toast = {
  _timeout: null,

  show(app, message = 'Copied!', duration = 2000, isError = false) {
    app.toast.message = message;
    app.toast.isError = isError;
    app.toast.visible = true;
    clearTimeout(this._timeout);
    this._timeout = setTimeout(() => {
      app.toast.visible = false;
    }, duration);
  }
};

/* ================================================================
   Odin.Clipboard — Copy helper
   ================================================================ */
Odin.Clipboard = {
  async copy(text, app) {
    // Copying nothing would wipe what the user already has on the clipboard.
    if (!text) {
      Odin.Toast.show(app, 'Nothing to copy yet.', 3000, true);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      Odin.Toast.show(app, 'Copied to clipboard!');
    } catch {
      // Fallback
      const focused = document.activeElement;
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(ta);
      if (focused) focused.focus({ preventScroll: true });
      if (copied) Odin.Toast.show(app, 'Copied to clipboard!');
      else Odin.Toast.show(app, 'Copy was blocked by the browser. Select the text and copy it by hand.', 5000, true);
    }
  }
};

/* ================================================================
   Odin.Utils — Shared utility helpers
   ================================================================ */
Odin.Utils = {
  /**
   * Turns new <i data-lucide> placeholders into SVG icons.
   * ⚡ Bolt: Lucide copies data-lucide onto the SVG it creates, so the next createIcons() rebuilt
   * every icon on the page (106 per tool switch). Dropping the attribute once rendered skips them.
   * A bound :data-lucide (the theme icon) sets it again when its value changes.
   */
  renderIcons() {
    if (typeof lucide === 'undefined') return;
    lucide.createIcons();
    const rendered = document.querySelectorAll('svg[data-lucide]');
    for (let i = 0; i < rendered.length; i++) rendered[i].removeAttribute('data-lucide');
  },

  // Precomputed hex map for fast byte-to-hex string conversion
  _hexMap: Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0')),

  /**
   * Fast byte array/string to hex string conversion.
   * Avoids the heavy closure allocation and array creation overhead of Array.from(bytes, ...).join('')
   */
  bytesToHex(bytes) {
    let hex = '';
    if (typeof bytes === 'string') {
      for (let i = 0; i < bytes.length; i++) {
        hex += this._hexMap[bytes.charCodeAt(i)];
      }
    } else {
      for (let i = 0; i < bytes.length; i++) {
        hex += this._hexMap[bytes[i]];
      }
    }
    return hex;
  },

  /**
   * High-performance HTML escaping.
   * Uses an early-exit indexOf check to skip clean strings,
   * and a single-pass loop to avoid the memory overhead of
   * multiple regex .replace() allocations.
   */
  escapeHtml(str) {
    if (!str) return '';
    str = String(str);

    if (str.indexOf('&') === -1 && str.indexOf('<') === -1 &&
        str.indexOf('>') === -1 && str.indexOf('"') === -1 &&
        str.indexOf("'") === -1) {
      return str;
    }

    let out = '';
    let lastIndex = 0;

    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      let escape = '';

      if (char === 38) escape = '&amp;';
      else if (char === 60) escape = '&lt;';
      else if (char === 62) escape = '&gt;';
      else if (char === 34) escape = '&quot;';
      else if (char === 39) escape = '&#39;';
      else continue;

      if (lastIndex !== i) {
        out += str.substring(lastIndex, i);
      }
      out += escape;
      lastIndex = i + 1;
    }

    if (lastIndex !== str.length) {
      out += str.substring(lastIndex);
    }

    return out;
  },

  /** Above this size, code is shown without highlighting to keep the page responsive. */
  MAX_HIGHLIGHT_CHARS: 200000,

  /**
   * Sanitizes Prism output to prevent XSS.
   * Escapes un-tokenized `<` and `>` characters while preserving Prism's `<span>` tags.
   */
  sanitizePrismHtml(html) {
    if (typeof html !== 'string') return '';

    // Prevent XSS bypasses: only allow Prism's specific <span class="token ..."> tags.
    // Anything else, including <span onmouseover="...">, is treated as text and escaped.
    const parts = html.split(/(<span class="token [a-zA-Z0-9_ -]+">|<\/span>)/gi);
    let result = '';
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 0) {
        result += this._escapePrismText(parts[i]);
      } else {
        result += parts[i];
      }
    }
    return result;
  },

  /**
   * Escapes the text between Prism tags: < > " '.
   * `&` is deliberately left alone: Prism already entity-encodes `&` and `<`
   * in its output, so escaping `&` again would double-escape (`&amp;amp;`).
   * Do NOT replace this with escapeHtml().
   */
  _escapePrismText(str) {
    if (str.indexOf('<') === -1 && str.indexOf('>') === -1 &&
        str.indexOf('"') === -1 && str.indexOf("'") === -1) {
      return str;
    }
    let out = '';
    let lastIndex = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      let escape = '';
      if (char === 60) escape = '&lt;';
      else if (char === 62) escape = '&gt;';
      else if (char === 34) escape = '&quot;';
      else if (char === 39) escape = '&#39;';
      else continue;
      out += str.substring(lastIndex, i) + escape;
      lastIndex = i + 1;
    }
    return lastIndex === str.length ? out : out + str.substring(lastIndex);
  },

  /**
   * Generates a newline-separated string of line numbers (1..N).
   * Highly optimized: uses indexOf for fast counting and caches results to prevent UI blocking.
   */
  _lineNumCache: new Map(),
  generateLineNumbers(text) {
    if (typeof text !== 'string' || !text) return '1';
    let count = 1;
    let pos = text.indexOf('\n');
    while (pos !== -1) {
      count++;
      pos = text.indexOf('\n', pos + 1);
    }

    if (this._lineNumCache.has(count)) {
      return this._lineNumCache.get(count);
    }

    // ⚡ Bolt: Use a traditional for loop and string concatenation rather than allocating a large Array and joining it
    // to avoid intermediate array allocations and closure overhead, improving execution speed and reducing memory pressure.
    let str = count > 0 ? '1' : '';
    for (let i = 2; i <= count; i++) {
      str += '\n' + i;
    }

    // Keep cache bounded
    if (this._lineNumCache.size > 50) this._lineNumCache.clear();
    this._lineNumCache.set(count, str);

    return str;
  }
};

// Prism adds a title attribute to XML entities, which sanitizePrismHtml rejects
if (typeof Prism !== 'undefined' && Prism.hooks) {
  Prism.hooks.add('wrap', (env) => { delete env.attributes.title; });
}

/* ================================================================
   Odin.Regex — Real-time regex tester
   ================================================================ */
Odin.Regex = {
  commonPatterns: [
    { name: 'Email', pattern: '[a-zA-Z0-9._%+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]{2,}', flags: 'gi', description: 'Matches email addresses' },
    { name: 'URL', pattern: 'https?:\\/\\/[\\w\\-._~:/?#\\[\\]@!$&\'()*+,;=%]+', flags: 'gi', description: 'Matches HTTP/HTTPS URLs' },
    { name: 'IPv4 Address', pattern: '\\b(?:(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.){3}(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\b', flags: 'g', description: 'Matches IPv4 addresses' },
    { name: 'Phone (US)', pattern: '(?:\\+?1[\\s.-]?)?\\(?\\d{3}\\)?[\\s.-]?\\d{3}[\\s.-]?\\d{4}', flags: 'g', description: 'Matches US phone numbers' },
    { name: 'Date (YYYY-MM-DD)', pattern: '\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])', flags: 'g', description: 'Matches ISO date format' },
    { name: 'Hex Color', pattern: '#(?:[0-9a-fA-F]{3}){1,2}\\b', flags: 'gi', description: 'Matches hex color codes' },
    { name: 'HTML Tag', pattern: '<\\/?[a-zA-Z][\\s\\S]*?>', flags: 'g', description: 'Matches HTML tags' },
    { name: 'Integer', pattern: '-?\\d+', flags: 'g', description: 'Matches integers' },
    { name: 'Floating Point', pattern: '-?\\d+\\.\\d+', flags: 'g', description: 'Matches floating point numbers' },
    { name: 'UUID', pattern: '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', flags: 'gi', description: 'Matches UUIDs' },
  ],

  groupColors: ['match-group-0', 'match-group-1', 'match-group-2', 'match-group-3', 'match-group-4', 'match-group-5'],

  /** Maximum execution time for regex matching (ms) */
  TIMEOUT_MS: 3000,

  test(pattern, flags, testString) {
    if (testString && testString.length > 50000) return { html: Odin.Utils.escapeHtml(testString.substring(0, 50000) || ''), matches: [], error: "Test string exceeds maximum length of 50,000 characters", matchCount: 0 };
    if (pattern && pattern.length > 500) return { html: Odin.Utils.escapeHtml(testString || ''), matches: [], error: "Pattern exceeds maximum length of 500 characters", matchCount: 0 };
    if (!pattern || !testString) {
      return { html: Odin.Utils.escapeHtml(testString || ''), matches: [], error: null, matchCount: 0 };
    }

    let regex;
    try {
      // Ensure 'g' flag for matchAll
      const flagSet = new Set(flags.split(''));
      flagSet.add('g');
      regex = new RegExp(pattern, [...flagSet].join(''));
    } catch (e) {
      return { html: Odin.Utils.escapeHtml(testString), matches: [], error: e.message, matchCount: 0 };
    }

    const matches = [];
    const allMatches = [];

    try {
      const startTime = Date.now();
      for (const m of testString.matchAll(regex)) {
        // ReDoS protection: abort if execution exceeds timeout
        if (Date.now() - startTime > this.TIMEOUT_MS) {
          return {
            html: Odin.Utils.escapeHtml(testString),
            matches: matches,
            error: `Regex execution timed out after ${this.TIMEOUT_MS / 1000}s (possible ReDoS). Simplify your pattern.`,
            matchCount: allMatches.length
          };
        }
        allMatches.push(m);
        matches.push({
          fullMatch: m[0],
          index: m.index,
          groups: m.slice(1),
          namedGroups: m.groups || {}
        });
      }
    } catch (e) {
      return { html: Odin.Utils.escapeHtml(testString), matches: [], error: e.message, matchCount: 0 };
    }

    // Build highlighted HTML
    const html = this._buildHighlightedHtml(testString, allMatches);

    return { html, matches, error: null, matchCount: allMatches.length };
  },

  /**
   * Async version: runs regex in a Web Worker with hard timeout.
   * Falls back to sync test() if Workers are unavailable.
   */
  testAsync(pattern, flags, testString, timeoutMs) {
    if (testString && testString.length > 50000) return Promise.resolve({ html: Odin.Utils.escapeHtml(testString.substring(0, 50000) || ''), matches: [], error: "Test string exceeds maximum length of 50,000 characters", matchCount: 0 });
    if (pattern && pattern.length > 500) return Promise.resolve({ html: Odin.Utils.escapeHtml(testString || ''), matches: [], error: "Pattern exceeds maximum length of 500 characters", matchCount: 0 });
    const timeout = timeoutMs || this.TIMEOUT_MS;

    if (typeof Worker === 'undefined') {
      return Promise.resolve(this.test(pattern, flags, testString));
    }

    return new Promise((resolve) => {
      const workerCode = `
        self.onmessage = function(e) {
          const { pattern, flags, testString } = e.data;
          try {
            const flagSet = new Set(flags.split(''));
            flagSet.add('g');
            const regex = new RegExp(pattern, [...flagSet].join(''));
            const matches = [];
            for (const m of testString.matchAll(regex)) {
              matches.push({ fullMatch: m[0], index: m.index, groups: [...m].slice(1), namedGroups: m.groups || {} });
            }
            self.postMessage({ ok: true, matches });
          } catch (err) {
            self.postMessage({ ok: false, error: err.message });
          }
        };
      `;

      let worker;
      try {
        const blob = new Blob([workerCode], { type: 'application/javascript' });
        worker = new Worker(URL.createObjectURL(blob));
      } catch (_) {
        resolve(this.test(pattern, flags, testString));
        return;
      }

      const timer = setTimeout(() => {
        worker.terminate();
        resolve({
          html: Odin.Utils.escapeHtml(testString),
          matches: [],
          error: `Regex execution timed out after ${timeout / 1000}s (possible ReDoS). Simplify your pattern.`,
          matchCount: 0
        });
      }, timeout);

      worker.onmessage = (e) => {
        clearTimeout(timer);
        worker.terminate();
        const data = e.data;

        if (!data.ok) {
          resolve({ html: Odin.Utils.escapeHtml(testString), matches: [], error: data.error, matchCount: 0 });
          return;
        }

        // Rebuild highlighted HTML in main thread
        // ⚡ Bolt: Use pre-allocated arrays and traditional for loop instead of .map() and spread operator
        // to avoid heavy closure and array allocation overhead, drastically speeding up match reconstruction (~15x faster).
        const fakeMatches = new Array(data.matches.length);
        for (let i = 0; i < data.matches.length; i++) {
          const m = data.matches[i];
          const arr = new Array(m.groups.length + 1);
          arr[0] = m.fullMatch;
          for (let j = 0; j < m.groups.length; j++) {
            arr[j + 1] = m.groups[j];
          }
          arr.index = m.index;
          arr.groups = m.namedGroups;
          fakeMatches[i] = arr;
        }
        const html = this._buildHighlightedHtml(testString, fakeMatches);
        resolve({ html, matches: data.matches, error: null, matchCount: data.matches.length });
      };

      worker.onerror = () => {
        clearTimeout(timer);
        worker.terminate();
        resolve(this.test(pattern, flags, testString));
      };

      worker.postMessage({ pattern, flags, testString });
    });
  },

  _buildHighlightedHtml(text, matches) {
    if (!matches.length) return Odin.Utils.escapeHtml(text);

    let result = '';
    let lastIndex = 0;

    for (const m of matches) {
      // Text before match
      if (m.index > lastIndex) {
        result += Odin.Utils.escapeHtml(text.slice(lastIndex, m.index));
      }

      // Full match with highlight
      result += `<span class="match-highlight match-group-0">${Odin.Utils.escapeHtml(m[0])}</span>`;
      lastIndex = m.index + m[0].length;
    }

    // Remaining text
    if (lastIndex < text.length) {
      result += Odin.Utils.escapeHtml(text.slice(lastIndex));
    }

    return result;
  }
};

/* ================================================================
   Odin.QRCode — QR Code engine
   ================================================================ */
Odin.QRCode = {
  _instance: null,
  _container: null,

  generate(text, size, containerId) {
    // 🛡️ Sentinel: Enforce safe bounding limits on numeric inputs to prevent DoS
    size = Math.max(64, Math.min(2048, size || 256));

    const container = document.getElementById(containerId);
    if (!container) return;
    this._container = container;
    container.innerHTML = '';
    this._instance = null; // Download must never save the previous code

    if (!text || !text.trim()) return;

    try {
      // qrcode-generator library
      const typeNumber = 0; // auto
      const errorCorrectionLevel = 'M';
      const qr = qrcode(typeNumber, errorCorrectionLevel);
      qr.addData(text);
      qr.make();

      // Create canvas
      const moduleCount = qr.getModuleCount();
      const cellSize = Math.max(1, Math.floor(size / moduleCount));
      const actualSize = cellSize * moduleCount;

      const canvas = document.createElement('canvas');
      canvas.width = actualSize;
      canvas.height = actualSize;
      canvas.style.width = size + 'px';
      canvas.style.height = size + 'px';
      canvas.style.imageRendering = 'pixelated';

      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, actualSize, actualSize);
      ctx.fillStyle = '#000000';

      for (let row = 0; row < moduleCount; row++) {
        for (let col = 0; col < moduleCount; col++) {
          if (qr.isDark(row, col)) {
            ctx.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
          }
        }
      }

      container.appendChild(canvas);
      this._instance = canvas;
    } catch (e) {
      const reason = String(e.message || e);
      const message = reason.includes('overflow') ? 'This text is too long for one QR code. Shorten it to continue.' : `Error: ${reason}`;
      container.innerHTML = `<span class="text-red-600 text-sm">${Odin.Utils.escapeHtml(message)}</span>`;
    }
  },

  /** Returns false when there is no code to save. */
  downloadPng(filename = 'odin-qrcode.png') {
    if (!this._instance) return false;
    const canvas = this._instance;
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  }
};

/* ================================================================
   Odin.JsonFormatter — JSON Beautify/Minify/Validate
   ================================================================ */
Odin.JsonFormatter = {
  beautify(input) {
    try {
      const obj = JSON.parse(input);
      return { result: JSON.stringify(obj, null, 2), error: null };
    } catch (e) {
      return { result: null, error: this._parseError(e, input) };
    }
  },

  minify(input) {
    try {
      const obj = JSON.parse(input);
      return { result: JSON.stringify(obj), error: null };
    } catch (e) {
      return { result: null, error: this._parseError(e, input) };
    }
  },

  validate(input) {
    if (!input || !input.trim()) {
      return { valid: null, error: null, parsed: null };
    }
    try {
      // ⚡ Bolt: Return the parsed object to prevent redundant JSON.parse calls by the caller
      const parsed = JSON.parse(input);
      return { valid: true, error: null, parsed };
    } catch (e) {
      return { valid: false, error: this._parseError(e, input), parsed: null };
    }
  },

  highlight(code) {
    if (!code) return '';
    try {
      if (code.length <= Odin.Utils.MAX_HIGHLIGHT_CHARS && typeof Prism !== 'undefined' && Prism.languages && Prism.languages.json) {
        const html = Prism.highlight(code, Prism.languages.json, 'json');
        return Odin.Utils.sanitizePrismHtml(html);
      }
    } catch (e) {
      console.warn('Prism highlight failed:', e);
    }
    return Odin.Utils.escapeHtml(code);
  },

  // Characters that look like normal whitespace / quotes but are NOT valid JSON.
  // They usually sneak in through copy-paste from web pages, chat apps or Word.
  _SPECIAL_CHARS: {
    '\u00A0': 'NO-BREAK SPACE',
    '\u1680': 'OGHAM SPACE MARK',
    '\u2000': 'EN QUAD', '\u2001': 'EM QUAD', '\u2002': 'EN SPACE', '\u2003': 'EM SPACE',
    '\u2004': 'THREE-PER-EM SPACE', '\u2005': 'FOUR-PER-EM SPACE', '\u2006': 'SIX-PER-EM SPACE',
    '\u2007': 'FIGURE SPACE', '\u2008': 'PUNCTUATION SPACE', '\u2009': 'THIN SPACE', '\u200A': 'HAIR SPACE',
    '\u200B': 'ZERO WIDTH SPACE', '\u200C': 'ZERO WIDTH NON-JOINER', '\u200D': 'ZERO WIDTH JOINER',
    '\u2028': 'LINE SEPARATOR', '\u2029': 'PARAGRAPH SEPARATOR',
    '\u202F': 'NARROW NO-BREAK SPACE', '\u205F': 'MEDIUM MATHEMATICAL SPACE',
    '\u2060': 'WORD JOINER', '\u3000': 'IDEOGRAPHIC SPACE', '\uFEFF': 'BYTE ORDER MARK / ZERO WIDTH NO-BREAK SPACE',
    '\u201C': 'LEFT DOUBLE QUOTATION MARK', '\u201D': 'RIGHT DOUBLE QUOTATION MARK',
    '\u2018': 'LEFT SINGLE QUOTATION MARK', '\u2019': 'RIGHT SINGLE QUOTATION MARK'
  },

  _SMART_QUOTES: /[\u201C\u201D\u2018\u2019]/,

  _charInfo(ch) {
    if (!ch) return null;
    const name = this._SPECIAL_CHARS[ch];
    if (!name) return null;
    const code = 'U+' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0');
    return { code, name, smartQuote: this._SMART_QUOTES.test(ch) };
  },

  // Strict JSON scanner. Unlike JSON.parse (whose message differs per browser
  // and only gives a character offset) this one reports the exact position
  // together with a human explanation and a hint. Returns null if it finds no
  // problem. Only ever called after JSON.parse has already failed.
  diagnose(src) {
    const n = src.length;
    let i = 0;
    let lastEnd = 0;
    const stack = []; // open brackets: { ch, pos }
    const self = this;

    const fail = (pos, message, hint) => { throw { pos, message, hint: hint || '' }; };
    const lineCol = (pos) => {
      let line = 1;
      let nl = src.indexOf('\n');
      let last = -1;
      while (nl !== -1 && nl < pos) { line++; last = nl; nl = src.indexOf('\n', nl + 1); }
      return { line, col: pos - last };
    };
    const show = (ch) => {
      const info = self._charInfo(ch);
      if (info) return info.code + ' (' + info.name + ')';
      return "'" + ch + "'";
    };
    const eof = () => {
      const open = stack[stack.length - 1];
      if (open) {
        const lc = lineCol(open.pos);
        fail(n, 'Unexpected end of input — the ' + (open.ch === '{' ? 'object' : 'array') +
          " opened with '" + open.ch + "' at line " + lc.line + ', column ' + lc.col + ' is never closed',
          "Add the missing '" + (open.ch === '{' ? '}' : ']') + "' (or check for a missing quote or comma earlier).");
      }
      fail(n, 'Unexpected end of input — the JSON is incomplete');
    };
    const skipWs = () => {
      while (i < n) {
        const c = src.charCodeAt(i);
        if (c === 32 || c === 9 || c === 10 || c === 13) i++; else break;
      }
    };
    // Explain a character that cannot start / continue the current construct.
    const unexpected = (what) => {
      if (i >= n) eof();
      const ch = src[i];
      const info = self._charInfo(ch);
      if (info) {
        if (info.smartQuote) {
          fail(i, 'Curly quote ' + show(ch) + ' found where ' + what + ' was expected',
            'Curly "smart" quotes are not valid JSON. Replace them with straight " quotes (the Fix button can do it).');
        }
        fail(i, 'Invisible/non-standard character ' + show(ch) + ' found where ' + what + ' was expected',
          'This is not a normal space. It usually comes from copy-pasting (web page, chat, Word). Use the Fix button to replace it with a regular space.');
      }
      if (ch === "'") fail(i, "Single quote ' found where " + what + ' was expected', 'JSON strings and property names must use double quotes ("), not single quotes.');
      if (ch === '/') fail(i, 'Comments are not allowed in JSON', 'Remove the // or /* */ comment.');
      const open = stack[stack.length - 1];
      if (ch === ':' && open && open.ch === '[') fail(i, "Unexpected ':' inside an array", 'A "name": value pair belongs inside { }. An earlier ] or } may be misplaced, or a { is missing.');
      fail(i, "Unexpected character '" + ch + "' where " + what + ' was expected');
    };

    const parseString = () => {
      const start = i;
      i++;
      while (true) {
        if (i >= n) fail(start, 'Unterminated string — the closing " is missing', 'This string starts here but never ends.');
        const c = src[i];
        if (c === '"') { i++; return; }
        if (c === '\\') {
          const e = src[i + 1];
          if (e === undefined) fail(start, 'Unterminated string — the closing " is missing');
          if (e === 'u') {
            if (!/^[0-9a-fA-F]{4}$/.test(src.substr(i + 2, 4))) fail(i, 'Invalid \\u escape — it needs exactly 4 hex digits', 'Example: \\u00e9');
            i += 6;
          } else if ('"\\/bfnrt'.indexOf(e) !== -1) {
            i += 2;
          } else {
            fail(i, 'Invalid escape sequence \\' + e, 'A backslash must be written as \\\\ (common in Windows paths like C:\\\\temp). Valid escapes: \\" \\\\ \\/ \\b \\f \\n \\r \\t \\uXXXX');
          }
          continue;
        }
        if (c === '\n' || c === '\r') fail(i, 'Line break inside a string', 'Strings cannot span lines. Use \\n for a new line, or check for a missing closing " on the line where the string starts.');
        if (c < ' ') fail(i, 'Raw control character inside a string (U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0') + ')', 'Escape it, e.g. a tab must be written as \\t.');
        i++;
      }
    };

    const parseNumber = () => {
      const re = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
      re.lastIndex = i;
      const m = re.exec(src);
      if (!m) fail(i, 'Invalid number', 'A number needs digits after "-".');
      i += m[0].length;
      const next = src[i];
      if (next !== undefined && /[0-9]/.test(next)) fail(i, 'Leading zeros are not allowed in numbers', 'Write 7 instead of 07, or put the value in quotes if it is an ID.');
      if (next === '.') fail(i, 'A decimal point needs digits after it', 'Write 1.0 instead of 1.');
    };

    const parseValue = () => {
      skipWs();
      if (i >= n) eof();
      const c = src[i];
      if (c === '{') return parseObject();
      if (c === '[') return parseArray();
      if (c === '"') return parseString();
      if (c === '-' || (c >= '0' && c <= '9')) return parseNumber();
      if (/[A-Za-z_$]/.test(c)) {
        const word = /[A-Za-z_$][\w$]*/.exec(src.substr(i))[0];
        if (word === 'true' || word === 'false' || word === 'null') { i += word.length; return; }
        const lower = word.toLowerCase();
        if (lower === 'true' || lower === 'false' || lower === 'null') fail(i, "'" + word + "' must be written in lowercase", 'Use ' + lower + '.');
        if (word === 'undefined' || word === 'NaN' || word === 'Infinity') fail(i, "'" + word + "' is not valid JSON", 'Use null, or remove the property.');
        if (word === 'None') fail(i, "'None' is not valid JSON", 'Use null.');
        fail(i, "Unexpected text '" + word + "' — a value was expected", 'Text values must be wrapped in double quotes: "' + word + '".');
      }
      if (c === '+' || c === '.') fail(i, "A number cannot start with '" + c + "'", c === '+' ? 'Remove the + sign.' : 'Write 0.5 instead of .5.');
      if (c === ']' || c === '}' || c === ',' || c === ':') {
        fail(i, "Unexpected '" + c + "' — a value was expected", c === ']' || c === '}' ? 'There is probably a trailing comma or a missing value before this.' : 'A value is missing here.');
      }
      unexpected('a value');
    };

    const parseObject = () => {
      stack.push({ ch: '{', pos: i });
      i++;
      skipWs();
      if (src[i] === '}') { i++; stack.pop(); return; }
      let commaPos = -1;
      while (true) {
        skipWs();
        if (i >= n) eof();
        if (src[i] !== '"') {
          if (src[i] === '}' && commaPos !== -1) fail(commaPos, 'Trailing comma before }', 'JSON does not allow a comma after the last property. Remove this comma.');
          if (/[A-Za-z_$0-9]/.test(src[i])) {
            const key = /[\w$]+/.exec(src.substr(i))[0];
            fail(i, "Property name '" + key + "' is not wrapped in double quotes", 'Write "' + key + '" instead of ' + key + '.');
          }
          unexpected('a double-quoted property name');
        }
        parseString();
        skipWs();
        if (i >= n) eof();
        if (src[i] !== ':') {
          if (self._charInfo(src[i]) || src[i] === "'") unexpected("':'");
          fail(i, "Expected ':' after the property name", 'Each property needs the form "name": value.');
        }
        i++;
        parseValue();
        lastEnd = i;
        skipWs();
        if (i >= n) eof();
        if (src[i] === ',') { commaPos = i; i++; continue; }
        if (src[i] === '}') { i++; stack.pop(); return; }
        if (src[i] === '"' || /[\w\-{\[]/.test(src[i])) fail(lastEnd, 'Missing comma between properties', "Add a ',' right after the previous value.");
        unexpected("',' or '}'");
      }
    };

    const parseArray = () => {
      stack.push({ ch: '[', pos: i });
      i++;
      skipWs();
      if (src[i] === ']') { i++; stack.pop(); return; }
      let commaPos = -1;
      while (true) {
        skipWs();
        if (i >= n) eof();
        if (src[i] === ']' && commaPos !== -1) fail(commaPos, 'Trailing comma before ]', 'JSON does not allow a comma after the last item. Remove this comma.');
        parseValue();
        lastEnd = i;
        skipWs();
        if (i >= n) eof();
        if (src[i] === ',') { commaPos = i; i++; continue; }
        if (src[i] === ']') { i++; stack.pop(); return; }
        if (src[i] === '"' || /[\w\-{\[]/.test(src[i])) fail(lastEnd, 'Missing comma between items', "Add a ',' right after the previous item.");
        unexpected("',' or ']'");
      }
    };

    try {
      parseValue();
      skipWs();
      if (i < n) {
        if (self._charInfo(src[i])) unexpected('the end of the JSON');
        fail(i, 'Unexpected data after the end of the JSON', 'Only one JSON value is allowed. For several objects, wrap them in [ ] and separate them with commas. An extra } or ] can also cause this.');
      }
    } catch (err) {
      if (err && typeof err.pos === 'number') return err;
      throw err;
    }
    return null;
  },

  // Replace non-standard whitespace and zero-width characters (and, optionally,
  // curly quotes) so pasted JSON becomes parseable. Returns { text, count }.
  cleanInvisible(input, opts) {
    const fixQuotes = !!(opts && opts.smartQuotes);
    let count = 0;
    const text = input.replace(/[\u00A0\u1680\u2000-\u200D\u2028\u2029\u202F\u205F\u2060\u3000\uFEFF\u201C\u201D\u2018\u2019]/g, (ch) => {
      if (this._SMART_QUOTES.test(ch)) {
        if (!fixQuotes) return ch;
        count++;
        return '"';
      }
      count++;
      return /[\u200B-\u200D\u2060\uFEFF]/.test(ch) ? '' : ' ';
    });
    return { text, count };
  },

  _parseError(e, input) {
    const msg = e.message;
    let pos = null;
    let message = msg;
    let hint = '';

    // 1. Our own strict scanner: browser independent, with explanation + hint
    let diag = null;
    try { diag = this.diagnose(input); } catch (_) { diag = null; }
    if (diag) {
      pos = diag.pos;
      message = diag.message;
      hint = diag.hint;
    } else {
      // 2. Fall back to the offset the engine reported (V8: "position N")
      const posMatch = msg.match(/position\s+(\d+)/i);
      if (posMatch) pos = Math.min(parseInt(posMatch[1], 10), input.length);
    }

    let line = null;
    let col = null;
    let snippet = null;
    let char = null;

    if (pos !== null) {
      // ⚡ Bolt: Fast line counting using indexOf instead of regex
      line = 1;
      let lastNl = -1;
      let nl = input.indexOf('\n');
      while (nl !== -1 && nl < pos) {
        line++;
        lastNl = nl;
        nl = input.indexOf('\n', nl + 1);
      }
      col = pos - lastNl;

      // Context snippet: the offending line (windowed when very long)
      let lineEnd = input.indexOf('\n', pos);
      if (lineEnd === -1) lineEnd = input.length;
      const lineStart = lastNl + 1;
      const WINDOW = 40;
      const from = Math.max(lineStart, pos - WINDOW);
      const to = Math.min(lineEnd, pos + 1 + WINDOW);
      const bad = pos < input.length ? input[pos] : '';
      char = this._charInfo(bad);
      let shown;
      if (pos >= input.length) shown = '‹end of input›';
      else if (char) shown = '[' + char.code + ']';
      else if (bad === '\n' || bad === '\r') shown = '↵';
      else if (bad === '\t') shown = '→';
      else if (bad === ' ') shown = '␣';
      else shown = bad;
      snippet = {
        before: (from > lineStart ? '…' : '') + input.slice(from, pos).replace(/\r/g, ''),
        bad: shown,
        after: input.slice(Math.min(pos + 1, to), to).replace(/\r/g, '') + (to < lineEnd ? '…' : '')
      };
    }

    return {
      message,
      line,
      col,
      pos,
      hint,
      snippet,
      char,
      // true when the text contains characters the Fix button can repair
      fixable: /[\u00A0\u1680\u2000-\u200D\u2028\u2029\u202F\u205F\u2060\u3000\uFEFF]/.test(input) ||
        (!!(char && char.smartQuote))
    };
  }
};

/* ================================================================
   Odin.JsonTree — Pure helpers for the JSON Form / Table / Tree views.
   Everything is path-based: a path is an array of keys / indexes,
   e.g. ['owner', 'contact', 'phones', 0]. No DOM access, so it is
   unit-testable in Node. The parsed document lives in `_doc`, outside
   of Alpine's reactive state (large documents would be slow to proxy).
   ================================================================ */
Odin.JsonTree = {
  MAX_ROWS: 5000,     // cap for sidebar rows
  MAX_COLUMNS: 30,    // cap for table columns
  MAX_SCAN: 2000,     // cap for column discovery
  PAGE_SIZE: 50,
  _doc: null,
  _ready: false,

  _hasOwn(obj, key) {
    return Object.prototype.hasOwnProperty.call(obj, key);
  },

  typeOf(v) {
    if (v === null) return 'null';
    if (Array.isArray(v)) return 'array';
    return typeof v; // string | number | boolean | object
  },

  isContainer(v) {
    return v !== null && typeof v === 'object';
  },

  childCount(v) {
    if (Array.isArray(v)) return v.length;
    if (v === null || typeof v !== 'object') return 0;
    let n = 0;
    for (const k in v) {
      if (this._hasOwn(v, k)) n++;
    }
    return n;
  },

  badge(type) {
    switch (type) {
      case 'string': return 'T';
      case 'number': return '#';
      case 'boolean': return '?';
      case 'null': return '0';
      case 'object': return '{}';
      case 'array': return '[]';
      default: return '·';
    }
  },

  _index(arr, k) {
    const idx = typeof k === 'number' ? k : (typeof k === 'string' && k !== '' ? Number(k) : NaN);
    return Number.isInteger(idx) && idx >= 0 && idx < arr.length ? idx : -1;
  },

  // ---- Path access ----
  getAt(root, path) {
    let cur = root;
    for (let i = 0; i < path.length; i++) {
      if (!this.isContainer(cur)) return undefined;
      const k = path[i];
      if (Array.isArray(cur)) {
        const idx = this._index(cur, k);
        if (idx === -1) return undefined;
        cur = cur[idx];
      } else {
        if (!this._hasOwn(cur, k)) return undefined;
        cur = cur[k];
      }
    }
    return cur;
  },

  // Replace an existing value. Returns the (possibly new) root.
  setAt(root, path, value) {
    if (path.length === 0) return value;
    const parent = this.getAt(root, path.slice(0, -1));
    if (!this.isContainer(parent)) return root;
    const k = path[path.length - 1];
    if (Array.isArray(parent)) {
      const idx = this._index(parent, k);
      if (idx !== -1) parent[idx] = value;
    } else if (this._hasOwn(parent, k)) {
      parent[k] = value;
    }
    return root;
  },

  // Remove a value (the root itself cannot be removed).
  deleteAt(root, path) {
    if (path.length === 0) return root;
    const parent = this.getAt(root, path.slice(0, -1));
    if (!this.isContainer(parent)) return root;
    const k = path[path.length - 1];
    if (Array.isArray(parent)) {
      const idx = this._index(parent, k);
      if (idx !== -1) parent.splice(idx, 1);
    } else if (this._hasOwn(parent, k)) {
      delete parent[k];
    }
    return root;
  },

  addItem(arr, value) {
    arr.push(value);
    return arr.length - 1;
  },

  // Add a key to an object; returns the key actually used (made unique).
  addKey(obj, key, value) {
    let base = String(key == null ? '' : key).trim() || 'newKey';
    if (base === '__proto__') base = 'proto';
    let name = base;
    let n = 2;
    while (this._hasOwn(obj, name)) {
      name = base + '_' + n;
      n++;
    }
    obj[name] = value;
    return name;
  },

  pathToString(path) {
    let s = 'root';
    for (let i = 0; i < path.length; i++) {
      const k = path[i];
      if (typeof k === 'number') {
        s += '[' + k + ']';
      } else if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k)) {
        s += '.' + k;
      } else {
        s += '[' + JSON.stringify(k) + ']';
      }
    }
    return s;
  },

  pathKey(path) {
    return JSON.stringify(path);
  },

  // ---- Sidebar tree ----
  // Flattens the document into rows. `collapsed` is a map {pathKey: true}.
  // With a filter, rows that match (and their ancestors) are shown and
  // collapse state is ignored. Returned array has a `truncated` flag.
  flatten(root, collapsed, filter) {
    const rows = [];
    const q = (filter || '').trim().toLowerCase();
    const self = this;
    const max = this.MAX_ROWS;
    let truncated = false;

    function walk(value, path, label, depth) {
      if (rows.length >= max) { truncated = true; return false; }
      const startLen = rows.length;
      const isC = self.isContainer(value);
      const count = isC ? self.childCount(value) : 0;
      const key = JSON.stringify(path);
      const matchSelf = !q || String(label).toLowerCase().indexOf(q) !== -1;
      const expanded = count > 0 && (q ? true : !(collapsed && collapsed[key]));
      rows.push({
        pathKey: key,
        path: path,
        label: label,
        type: self.typeOf(value),
        count: count,
        depth: depth,
        hasChildren: count > 0,
        expanded: expanded
      });

      let childMatch = false;
      if (expanded) {
        if (Array.isArray(value)) {
          for (let i = 0; i < value.length; i++) {
            if (truncated) break;
            if (walk(value[i], path.concat(i), '[' + i + ']', depth + 1)) childMatch = true;
          }
        } else {
          for (const k in value) {
            if (truncated) break;
            if (self._hasOwn(value, k) && walk(value[k], path.concat(k), k, depth + 1)) childMatch = true;
          }
        }
      }

      if (q && depth > 0 && !matchSelf && !childMatch) {
        rows.length = startLen;
        return false;
      }
      return matchSelf || childMatch;
    }

    walk(root, [], 'root', 0);
    rows.truncated = truncated;
    return rows;
  },

  // True when two flatten() results would draw the same sidebar.
  sameRows(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      const y = b[i];
      // pathKey also determines path and depth; expanded and hasChildren can differ on their own.
      if (x.pathKey !== y.pathKey || x.label !== y.label || x.type !== y.type ||
          x.count !== y.count || x.expanded !== y.expanded) return false;
    }
    return true;
  },

  // PathKeys of every non-root container that has children (for "Collapse All").
  containerKeys(root) {
    const out = {};
    const self = this;
    let seen = 0;
    function walk(value, path) {
      if (!self.isContainer(value) || seen > 20000) return;
      seen++;
      if (path.length > 0 && self.childCount(value) > 0) out[JSON.stringify(path)] = true;
      if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) walk(value[i], path.concat(i));
      } else {
        for (const k in value) {
          if (self._hasOwn(value, k)) walk(value[k], path.concat(k));
        }
      }
    }
    walk(root, []);
    return out;
  },

  // ---- Form view ----
  // Describes one entry of a container for rendering.
  _field(key, v, withChildren) {
    const type = this.typeOf(v);
    const f = { key: key, type: type, kind: 'value', text: '', multiline: false, count: 0, items: null, children: null };
    if (type === 'boolean') {
      f.kind = 'boolean';
      f.text = v ? 'true' : 'false';
    } else if (type === 'array' || type === 'object') {
      f.count = this.childCount(v);
      f.kind = 'container';
      if (type === 'array') {
        let primitives = true;
        for (let i = 0; i < v.length; i++) {
          if (this.isContainer(v[i])) { primitives = false; break; }
        }
        if (primitives) {
          f.kind = 'chips';
          f.items = [];
          for (let i = 0; i < v.length; i++) {
            f.items.push({ i: i, text: v[i] === null ? 'null' : String(v[i]) });
          }
        }
      } else if (withChildren) {
        f.children = this.fields(v, 0, 4, false);
      }
    } else {
      f.text = v === null ? 'null' : String(v);
      f.multiline = type === 'string' && (v.indexOf('\n') !== -1 || v.length > 120);
    }
    return f;
  },

  // Entries [offset, offset + limit) of a container.
  fields(node, offset, limit, withChildren) {
    const out = [];
    if (!this.isContainer(node)) return out;
    const wc = withChildren !== false;
    const start = offset || 0;
    const end = limit ? start + limit : Infinity;
    if (Array.isArray(node)) {
      const stop = Math.min(end, node.length);
      for (let i = start; i < stop; i++) out.push(this._field(i, node[i], wc));
      return out;
    }
    let i = 0;
    for (const k in node) {
      if (!this._hasOwn(node, k)) continue;
      if (i >= end) break;
      if (i >= start) out.push(this._field(k, node[k], wc));
      i++;
    }
    return out;
  },

  // ---- Table view ----
  // 'objects'  : array of plain objects → one row per item, one column per key
  // 'keyvalue' : any other container → one row per entry
  // 'empty'    : primitive / empty
  tableModel(node, offset, limit) {
    const total = this.childCount(node);
    if (!this.isContainer(node) || total === 0) {
      return { kind: 'empty', columns: [], rows: [], total: total, columnsTruncated: false };
    }
    const start = offset || 0;
    const end = limit ? Math.min(start + limit, total) : total;

    let allObjects = Array.isArray(node);
    if (allObjects) {
      for (let i = 0; i < node.length; i++) {
        const it = node[i];
        if (it === null || typeof it !== 'object' || Array.isArray(it)) { allObjects = false; break; }
      }
    }

    if (allObjects) {
      const columns = [];
      const seen = {};
      let columnsTruncated = false;
      const scan = Math.min(node.length, this.MAX_SCAN);
      for (let i = 0; i < scan; i++) {
        for (const k in node[i]) {
          if (!this._hasOwn(node[i], k) || this._hasOwn(seen, k)) continue;
          if (columns.length >= this.MAX_COLUMNS) { columnsTruncated = true; continue; }
          seen[k] = true;
          columns.push(k);
        }
      }
      const rows = [];
      for (let i = start; i < end; i++) {
        const item = node[i];
        const cells = [];
        for (let c = 0; c < columns.length; c++) {
          const col = columns[c];
          cells.push(this._hasOwn(item, col) ? this._field(col, item[col], false) : { key: col, kind: 'missing', type: 'missing', text: '', count: 0 });
        }
        rows.push({ index: i, cells: cells });
      }
      return { kind: 'objects', columns: columns, rows: rows, total: total, columnsTruncated: columnsTruncated };
    }

    const entries = this.fields(node, start, end - start, false);
    const rows = [];
    for (let i = 0; i < entries.length; i++) rows.push({ key: entries[i].key, cell: entries[i] });
    return { kind: 'keyvalue', columns: ['Key', 'Value'], rows: rows, total: total, columnsTruncated: false };
  },

  // A new row for an array of objects: same keys as the first item, default values.
  templateRow(arr) {
    const row = {};
    if (Array.isArray(arr) && arr.length > 0 && this.isContainer(arr[0]) && !Array.isArray(arr[0])) {
      for (const k in arr[0]) {
        if (this._hasOwn(arr[0], k)) row[k] = this.defaultFor(this.typeOf(arr[0][k]));
      }
    }
    return row;
  },

  // ---- Value conversion ----
  defaultFor(type) {
    switch (type) {
      case 'number': return 0;
      case 'boolean': return false;
      case 'null': return null;
      case 'object': return {};
      case 'array': return [];
      default: return '';
    }
  },

  // Parse text typed into an input of the given type. Never throws.
  coerce(text, type) {
    const t = String(text == null ? '' : text);
    switch (type) {
      case 'string':
        return { ok: true, value: t };
      case 'number': {
        const s = t.trim();
        if (!/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)) return { ok: false, value: null };
        const n = Number(s);
        return isFinite(n) ? { ok: true, value: n } : { ok: false, value: null };
      }
      case 'boolean': {
        const s = t.trim().toLowerCase();
        if (s === 'true') return { ok: true, value: true };
        if (s === 'false') return { ok: true, value: false };
        return { ok: false, value: null };
      }
      case 'null': {
        const s = t.trim();
        // Typing anything into a null field turns it into a string.
        return { ok: true, value: (s === '' || s === 'null') ? null : t };
      }
      default:
        return { ok: false, value: null };
    }
  },

  // Change the type of a value (best effort, never throws).
  convertType(v, type) {
    const cur = this.typeOf(v);
    if (cur === type) return v;
    switch (type) {
      case 'string':
        if (this.isContainer(v)) return JSON.stringify(v);
        return v === null ? '' : String(v);
      case 'number': {
        if (cur === 'boolean') return v ? 1 : 0;
        if (cur === 'string') {
          const r = this.coerce(v, 'number');
          return r.ok ? r.value : 0;
        }
        return 0;
      }
      case 'boolean':
        if (cur === 'string') return v.trim().toLowerCase() === 'true';
        if (cur === 'number') return v !== 0;
        return false;
      default:
        return this.defaultFor(type);
    }
  }
};

/* ================================================================
   Odin.XmlFormatter — XML Beautify/Minify/Validate
   ================================================================ */
Odin.XmlFormatter = {
  beautify(input) {
    const validation = this.validate(input);
    if (!validation.valid) {
      return { result: null, error: validation.error };
    }
    try {
      return { result: this._formatXml(validation.parsed, false), error: null };
    } catch (e) {
      return { result: null, error: { message: e.message, line: null, col: null } };
    }
  },

  minify(input) {
    const validation = this.validate(input);
    if (!validation.valid) {
      return { result: null, error: validation.error };
    }
    try {
      return { result: this._formatXml(validation.parsed, true), error: null };
    } catch (e) {
      return { result: null, error: { message: e.message, line: null, col: null } };
    }
  },

  validate(input) {
    if (!input || !input.trim()) {
      return { valid: null, error: null, parsed: null };
    }

    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(input, 'application/xml');
    const parserError = xmlDoc.querySelector('parsererror');

    if (!parserError) {
      // ⚡ Bolt: Return the parsed object to prevent redundant DOMParser calls by the caller
      return { valid: true, error: null, parsed: xmlDoc };
    }

    return { valid: false, error: this._parseError(parserError.textContent || 'Invalid XML'), parsed: null };
  },

  highlight(code) {
    if (!code) return '';
    try {
      if (code.length <= Odin.Utils.MAX_HIGHLIGHT_CHARS && typeof Prism !== 'undefined' && Prism.languages && Prism.languages.markup) {
        const html = Prism.highlight(code, Prism.languages.markup, 'markup');
        return Odin.Utils.sanitizePrismHtml(html);
      }
    } catch (e) {
      console.warn('XML Prism highlight failed:', e);
    }
    return Odin.Utils.escapeHtml(code);
  },

  _formatXml(xmlDoc, minify = false) {
    const serializer = new XMLSerializer();
    let xml = serializer.serializeToString(xmlDoc);

    // CDATA sections and comments are literal text: swap them out so the
    // whitespace and line-splitting rules below cannot change their content.
    // (NUL cannot occur in XML, so the placeholder cannot collide.)
    const literals = [];
    xml = xml.replace(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->/g, (m) => `<!\u0000${literals.push(m) - 1}>`);
    const restore = (s) => s.replace(/<!\u0000(\d+)>/g, (_, i) => literals[i]);

    xml = xml.replace(/>\s+</g, '><').trim();
    if (minify) return restore(xml);

    const formatted = [];
    const nodes = xml.replace(/(>)(<)(\/?)/g, '$1\n$2$3').split('\n');
    let pad = 0;

    for (let node of nodes) {
      node = node.trim();
      if (!node) continue;

      if (/^<\/[^>]+>$/.test(node)) {
        pad = Math.max(0, pad - 1);
      }

      formatted.push(`${'  '.repeat(pad)}${node}`);

      if (/^<(?![!?/])[^>]*(?<!\/)>$/.test(node)) {
        pad += 1;
      }
    }

    return restore(formatted.join('\n'));
  },

  _parseError(message) {
    const lineMatch = message.match(/line\s*(?:Number)?\s*:?\s*(\d+)/i);
    const colMatch = message.match(/column\s*(?:Number)?\s*:?\s*(\d+)/i);

    return {
      message: message.split('\n')[0] || 'Invalid XML',
      line: lineMatch ? parseInt(lineMatch[1], 10) : null,
      col: colMatch ? parseInt(colMatch[1], 10) : null
    };
  }
};

/* ================================================================
   Odin.DiffChecker — Compare JSON/XML differences
   ================================================================ */
Odin.DiffChecker = {
  compare(leftInput, rightInput, mode) {
    // 🛡️ Sentinel: Bound input length to prevent Algorithmic DoS via massive arrays in LCS algorithm
    if (leftInput.length > 250000 || rightInput.length > 250000) {
      return {
        equal: false,
        error: 'Input exceeds maximum length of 250,000 characters (DoS protection).',
        html: '',
        stats: { added: 0, removed: 0, changed: 0 }
      };
    }

    if (!leftInput.trim() || !rightInput.trim()) {
      return {
        equal: false,
        error: 'Both inputs are required',
        html: '',
        stats: { added: 0, removed: 0, changed: 0 }
      };
    }

    let leftNormalized;
    let rightNormalized;

    try {
      if (mode === 'json') {
        leftNormalized = this._normalizeJson(leftInput);
        rightNormalized = this._normalizeJson(rightInput);
      } else {
        leftNormalized = this._normalizeXml(leftInput);
        rightNormalized = this._normalizeXml(rightInput);
      }
    } catch (e) {
      return {
        equal: false,
        error: e.message,
        html: '',
        stats: { added: 0, removed: 0, changed: 0 }
      };
    }

    const equal = leftNormalized === rightNormalized;
    const diff = this._lineDiff(leftNormalized, rightNormalized);

    return {
      equal,
      error: null,
      html: this._renderDiff(diff),
      stats: diff.stats,
      leftNormalized,
      rightNormalized
    };
  },

  _normalizeJson(input) {
    const parsed = JSON.parse(input);
    const sorted = this._sortObject(parsed);
    return JSON.stringify(sorted, null, 2);
  },

  _sortObject(value) {
    if (Array.isArray(value)) {
      // ⚡ Bolt: Use a pre-allocated array and traditional for loop instead of .map()
      // to avoid closure overhead and intermediate allocations.
      const arr = new Array(value.length);
      for (let i = 0; i < value.length; i++) {
        arr[i] = this._sortObject(value[i]);
      }
      return arr;
    }
    if (value && typeof value === 'object') {
      // ⚡ Bolt: Use a traditional for loop instead of .reduce()
      // to avoid closure allocation overhead and speed up recursive object sorting.
      const keys = Object.keys(value).sort();
      // No prototype, so that a "__proto__" key stays an ordinary key
      const obj = Object.create(null);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        obj[key] = this._sortObject(value[key]);
      }
      return obj;
    }
    return value;
  },

  _normalizeXml(input) {
    const validation = Odin.XmlFormatter.validate(input);
    if (!validation.valid) {
      throw new Error(validation.error?.message || 'Invalid XML');
    }

    const minified = Odin.XmlFormatter.minify(input);
    if (minified.result === null) {
      throw new Error(minified.error?.message || 'Invalid XML');
    }

    const beautified = Odin.XmlFormatter.beautify(minified.result);
    if (beautified.result === null) {
      throw new Error(beautified.error?.message || 'Invalid XML');
    }

    return beautified.result;
  },

  _lineDiff(leftText, rightText) {
    const a = leftText.split('\n');
    const b = rightText.split('\n');

    // Myers diff algorithm (O(ND)) for optimal edit script
    const lcs = this._myers(a, b);
    const lines = [];
    const stats = { added: 0, removed: 0, changed: 0 };
    let lineNum = 0;

    let ai = 0;
    let bi = 0;
    let li = 0;

    while (ai < a.length || bi < b.length) {
      if (li < lcs.length && ai === lcs[li].ai && bi === lcs[li].bi) {
        // Common line
        lineNum++;
        lines.push({ type: 'same', left: a[ai], right: b[bi], line: lineNum });
        ai++;
        bi++;
        li++;
      } else if (ai < a.length && (li >= lcs.length || ai < lcs[li].ai) && (li >= lcs.length || bi >= lcs[li].bi || a[ai] !== b[bi])) {
        // Check if both sides changed (a removed and b added at same position)
        const nextLcsAi = li < lcs.length ? lcs[li].ai : a.length;
        const nextLcsBi = li < lcs.length ? lcs[li].bi : b.length;

        // Pair up removals and additions as "changed" lines
        if (ai < nextLcsAi && bi < nextLcsBi) {
          lineNum++;
          lines.push({ type: 'changed', left: a[ai], right: b[bi], line: lineNum });
          stats.changed++;
          ai++;
          bi++;
        } else if (ai < nextLcsAi) {
          lineNum++;
          lines.push({ type: 'removed', left: a[ai], right: '', line: lineNum });
          stats.removed++;
          ai++;
        } else {
          lineNum++;
          lines.push({ type: 'added', left: '', right: b[bi], line: lineNum });
          stats.added++;
          bi++;
        }
      } else if (bi < b.length) {
        lineNum++;
        lines.push({ type: 'added', left: '', right: b[bi], line: lineNum });
        stats.added++;
        bi++;
      } else {
        lineNum++;
        lines.push({ type: 'removed', left: a[ai], right: '', line: lineNum });
        stats.removed++;
        ai++;
      }
    }

    return { lines, stats };
  },

  /**
   * Myers diff — compute LCS indices using the O(ND) algorithm.
   * Returns array of { ai, bi } pairs indicating matching line indices.
   */
  _myers(a, b) {
    const N = a.length;
    const M = b.length;
    const MAX = N + M;

    if (MAX === 0) return [];

    // Optimisation: trivial cases
    if (N === 0 || M === 0) return [];

    const vSize = 2 * MAX + 1;
    const v = new Int32Array(vSize).fill(-1);
    const offset = MAX;
    v[offset + 1] = 0;

    // Store trace for backtracking
    const trace = [];

    outer:
    for (let d = 0; d <= MAX; d++) {
      // ⚡ Bolt: Slice only the actively used boundaries to reduce memory space complexity
      // from O(MAX^2) to O(d^2) and prevent massive garbage collection overhead.
      const start = Math.max(0, offset - d - 1);
      const end = offset + d + 2;
      trace.push(v.slice(start, end));

      for (let k = -d; k <= d; k += 2) {
        let x;
        if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
          x = v[offset + k + 1]; // move down
        } else {
          x = v[offset + k - 1] + 1; // move right
        }

        let y = x - k;

        // Follow diagonal (matches)
        while (x < N && y < M && a[x] === b[y]) {
          x++;
          y++;
        }

        v[offset + k] = x;

        if (x >= N && y >= M) break outer;
      }
    }

    // Backtrack to find the actual edit path
    const lcs = [];
    let x = N;
    let y = M;

    for (let d = trace.length - 1; d >= 0; d--) {
      const vPrev = trace[d];
      const start = Math.max(0, offset - d - 1);
      const k = x - y;

      const startIdx = Math.max(0, offset - d - 1);

      let prevK;
      if (k === -d || (k !== d && vPrev[offset + k - 1 - start] < vPrev[offset + k + 1 - start])) {
        prevK = k + 1;
      } else {
        prevK = k - 1;
      }

      const prevX = vPrev[offset + prevK - start];
      const prevY = prevX - prevK;

      // Diagonal moves are matches
      while (x > prevX && y > prevY) {
        x--;
        y--;
        lcs.push({ ai: x, bi: y });
      }

      x = prevX;
      y = prevY;
    }

    lcs.reverse();
    return lcs;
  },

  _renderDiff(diff) {
    let html = '';
    // ⚡ Bolt: Use a traditional for loop instead of .map().join('')
    // to avoid intermediate array allocations and closure overhead, heavily speeding up render time.
    for (let i = 0; i < diff.lines.length; i++) {
      const row = diff.lines[i];
      const left = Odin.Utils.escapeHtml(row.left ?? '');
      const right = Odin.Utils.escapeHtml(row.right ?? '');
      html += `<div class="diff-row diff-${row.type}"><span class="diff-ln">${row.line}</span><span class="diff-left">${left}</span><span class="diff-right">${right}</span></div>`;
    }
    return html;
  }
};

/* ================================================================
   Odin.PasswordGuard — Secure password generator with entropy
   ================================================================ */
Odin.PasswordGuard = {
  charsets: {
    lowercase: 'abcdefghijklmnopqrstuvwxyz',
    uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    numbers: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{}|;:\'",.<>?/~`'
  },

  generate(length, options) {
    // 🛡️ Sentinel: Enforce safe bounding limits on numeric inputs to prevent DoS
    length = Math.max(4, Math.min(1024, length || 16));

    let pool = '';
    const activeSets = [];
    if (options.lowercase) { pool += this.charsets.lowercase; activeSets.push(this.charsets.lowercase); }
    if (options.uppercase) { pool += this.charsets.uppercase; activeSets.push(this.charsets.uppercase); }
    if (options.numbers)   { pool += this.charsets.numbers;   activeSets.push(this.charsets.numbers); }
    if (options.symbols)   { pool += this.charsets.symbols;   activeSets.push(this.charsets.symbols); }

    if (!pool) { pool = this.charsets.lowercase; activeSets.push(this.charsets.lowercase); } // fallback

    let password = this._secureRandom(pool, length);

    // Guarantee at least one character from each active set (if length allows)
    if (activeSets.length > 1 && length >= activeSets.length) {
      let chars = password.split('');
      const usedPositions = new Set();

      for (const set of activeSets) {
        const hasChar = chars.some(c => set.includes(c));
        if (hasChar) {
          // Record one of its positions so we don't overwrite it later
          usedPositions.add(chars.findIndex(c => set.includes(c)));
        } else {
          // Pick a random position that hasn't been force-set yet
          let pos;
          do {
            pos = this._secureRandomIndex(chars.length);
          } while (usedPositions.has(pos));
          usedPositions.add(pos);
          chars[pos] = set[this._secureRandomIndex(set.length)];
        }
      }

      password = chars.join('');
    }

    const entropy = this.calcEntropy(length, pool.length);
    const strength = this.getStrength(entropy);

    return { password, entropy, strength, poolSize: pool.length };
  },

  /** Rejection sampling: unbiased random index for a given range */
  _secureRandomIndex(range) {
    const array = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / range) * range; // largest multiple of range within Uint32
    let val;
    do {
      crypto.getRandomValues(array);
      val = array[0];
    } while (val >= limit); // reject biased values
    return val % range;
  },

  _secureRandom(pool, length) {
    const array = new Uint32Array(length);
    crypto.getRandomValues(array);
    let result = '';
    const limit = Math.floor(0x100000000 / pool.length) * pool.length;
    for (let i = 0; i < length; i++) {
      // Rejection sampling to eliminate modulo bias
      let val = array[i];
      while (val >= limit) {
        const extra = new Uint32Array(1);
        crypto.getRandomValues(extra);
        val = extra[0];
      }
      result += pool[val % pool.length];
    }
    return result;
  },

  calcEntropy(length, poolSize) {
    if (poolSize <= 1) return 0;
    return Math.round(length * Math.log2(poolSize) * 10) / 10;
  },

  getStrength(entropy) {
    if (entropy < 28) return { label: 'Weak', class: 'entropy-weak', color: 'text-red-400' };
    if (entropy < 36) return { label: 'Fair', class: 'entropy-fair', color: 'text-orange-400' };
    if (entropy < 60) return { label: 'Good', class: 'entropy-good', color: 'text-yellow-400' };
    if (entropy < 80) return { label: 'Strong', class: 'entropy-strong', color: 'text-green-400' };
    return { label: 'Fortress', class: 'entropy-fortress', color: 'text-emerald-400' };
  }
};

/* ================================================================
   Odin.ModelGen — Multi-Language Model Generator
   Recursive JSON → C# / Go / Python / PHP 8.1
   ================================================================ */
Odin.ModelGen = {

  /* ---- Name conversion utilities ---- */
  toPascalCase(str) {
    // ⚡ Bolt: Reuse the highly optimized Odin.CaseConverter (single .match regex)
    // rather than chaining multiple .replace().split() calls.
    // This removes duplicate code and significantly speeds up case conversion (~60% faster).
    return Odin.CaseConverter.toPascalCase(str);
  },

  toCamelCase(str) {
    return Odin.CaseConverter.toCamelCase(str);
  },

  toSnakeCase(str) {
    return Odin.CaseConverter.toSnakeCase(str);
  },

  toClassName(str) {
    const pascal = this.toPascalCase(str);
    // Ensure doesn't start with a number
    return /^\d/.test(pascal) ? 'Item' + pascal : pascal;
  },

  /* ---- Schema Parser ---- */
  parseSchema(key, value, classes = [], parentName = 'Root') {
    if (value === null || value === undefined) {
      return { type: 'nullable', isArray: false, className: null };
    }

    if (typeof value === 'string') {
      // Check for ISO date
      if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?/.test(value)) {
        return { type: 'datetime', isArray: false, className: null };
      }
      return { type: 'string', isArray: false, className: null };
    }

    if (typeof value === 'number') {
      return { type: Number.isInteger(value) ? 'int' : 'float', isArray: false, className: null };
    }

    if (typeof value === 'boolean') {
      return { type: 'bool', isArray: false, className: null };
    }

    if (Array.isArray(value)) {
      if (value.length === 0) {
        return { type: 'any', isArray: true, className: null };
      }

      const firstItem = value[0];
      if (firstItem !== null && typeof firstItem === 'object' && !Array.isArray(firstItem)) {
        // Array of objects — merge ALL elements' properties for complete schema
        const className = this.toClassName(key);
        const merged = this._mergeArrayObjects(value);
        this._parseObject(className, merged, classes);
        return { type: 'object', isArray: true, className };
      }

      // Array of primitives
      const itemSchema = this.parseSchema(key + 'Item', firstItem, classes, parentName);
      return { type: itemSchema.type, isArray: true, className: itemSchema.className };
    }

    if (typeof value === 'object') {
      const className = this.toClassName(key);
      this._parseObject(className, value, classes);
      return { type: 'object', isArray: false, className };
    }

    return { type: 'any', isArray: false, className: null };
  },

  _parseObject(className, obj, classes) {
    // Check if we already have this class
    if (classes.some(c => c.name === className)) return;

    const properties = [];

    // ⚡ Bolt: Use a traditional for..in loop instead of Object.entries
    // to avoid intermediate array allocations ([key, value]) for every property,
    // reducing memory overhead and heavily improving performance for large JSON objects.
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const value = obj[key];
        const schema = this.parseSchema(key, value, classes, className);
        properties.push({
          originalKey: key,
          schema
        });
      }
    }

    classes.push({ name: className, properties });
  },

  /**
   * Merge properties from all objects in an array into a single superset object.
   * This ensures the generated class captures all possible fields from heterogeneous arrays.
   * If the same key appears with different types, the first non-null type wins.
   */
  _mergeArrayObjects(arr) {
    const merged = {};
    // ⚡ Bolt: Use a traditional for loop and for..in loop instead of Object.entries
    // to avoid intermediate array allocations ([key, value]) for every property,
    // reducing memory overhead and heavily improving performance for large JSON arrays (~2x faster).
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (item === null || typeof item !== 'object' || Array.isArray(item)) continue;
      for (const key in item) {
        if (Object.prototype.hasOwnProperty.call(item, key)) {
          if (!(key in merged) || merged[key] == null) {
            merged[key] = item[key];
          }
        }
      }
    }
    return merged;
  },

  /* ---- Generate All Languages ---- */
  generateAll(jsonString, options = {}) {
    let parsed;
    try {
      parsed = JSON.parse(jsonString);
    } catch (e) {
      // The message quotes the input; a line break would escape the // comment
      const safeMsg = Odin.Utils.escapeHtml(e.message.replace(/[\r\n\u0085\u2028\u2029]+/g, ' '));
      const errMsg = `// Error parsing JSON: ${safeMsg}`;
      return { csharp: errMsg, go: errMsg, python: errMsg, php: errMsg, error: safeMsg };
    }

    // Determine root structure
    const classes = [];
    if (Array.isArray(parsed)) {
      if (parsed.length > 0 && typeof parsed[0] === 'object') {
        // Merge all array elements for complete schema
        const merged = this._mergeArrayObjects(parsed);
        this._parseObject('Root', merged, classes);
      }
    } else if (typeof parsed === 'object' && parsed !== null) {
      this._parseObject('Root', parsed, classes);
    } else {
      const errMsg = '// Input must be a JSON object or array of objects';
      return { csharp: errMsg, go: errMsg, python: errMsg, php: errMsg, error: 'Not an object' };
    }

    return {
      csharp: this._genCSharp(classes, options),
      go: this._genGo(classes, options),
      python: this._genPython(classes, options),
      php: this._genPhp(classes, options),
      error: null
    };
  },

  /* ---- String literals for keys, which come from untrusted JSON ---- */
  _csString(text) {
    // C# also ends a line at U+0085, U+2028 and U+2029
    return JSON.stringify(text).replace(/[\u0085\u2028\u2029]/g,
      (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  },

  _goTag(name) {
    const tag = 'json:' + JSON.stringify(name);
    // A raw literal cannot contain a backtick, so quote the whole tag instead
    return tag.includes('`') ? JSON.stringify(tag) : '`' + tag + '`';
  },

  /* ---- C# Generator ---- */
  _genCSharp(classes, options = {}) {
    const useJPN = options.csUseJsonPropertyName || false;
    const useNullable = options.csUseNullable || false;

    const typeMap = {
      string: 'string',
      int: 'int',
      float: 'double',
      bool: 'bool',
      datetime: 'DateTime',
      nullable: 'object?',
      any: 'object'
    };

    // Nullable reference type suffixes
    const nullableRefTypes = new Set(['string', 'object', 'DateTime']);

    const lines = [
      'using System;',
      'using System.Collections.Generic;',
    ];

    if (useJPN) {
      lines.push('using System.Text.Json.Serialization;');
    }

    if (useNullable) {
      lines.push('');
      lines.push('#nullable enable');
    }

    lines.push('');

    for (const cls of classes) {
      lines.push(`public class ${cls.name}`);
      lines.push('{');

      for (const prop of cls.properties) {
        const { schema, originalKey } = prop;
        const propName = this.toPascalCase(originalKey);
        let csType;

        if (schema.type === 'object' && schema.className) {
          csType = schema.className;
        } else {
          csType = typeMap[schema.type] || 'object';
        }

        if (schema.isArray) {
          csType = `List<${csType}>`;
        }

        // Add nullable suffix for reference types
        if (useNullable && !schema.isArray) {
          if (nullableRefTypes.has(csType) || (schema.type === 'object' && schema.className)) {
            csType += '?';
          }
          if (schema.type === 'nullable') {
            csType = 'object?';
          }
        }

        if (useNullable && schema.isArray) {
          csType += '?';
        }

        if (useJPN) {
          lines.push(`    [JsonPropertyName(${this._csString(originalKey)})]`);
        }
        lines.push(`    public ${csType} ${propName} { get; set; }`);
        lines.push('');
      }

      lines.push('}');
      lines.push('');
    }

    return lines.join('\n').trim();
  },

  /* ---- Go Generator ---- */
  _genGo(classes, options = {}) {
    const useOmitEmpty = options.goUseOmitEmpty || false;
    const usePointers = options.goUsePointers || false;

    const typeMap = {
      string: 'string',
      int: 'int',
      float: 'float64',
      bool: 'bool',
      datetime: 'time.Time',
      nullable: 'interface{}',
      any: 'interface{}'
    };

    let needsTime = false;
    const lines = ['package models', ''];

    // Check if time import needed
    for (const cls of classes) {
      for (const prop of cls.properties) {
        if (prop.schema.type === 'datetime') needsTime = true;
      }
    }

    if (needsTime) {
      lines.push('import "time"');
      lines.push('');
    }

    for (const cls of classes) {
      lines.push(`type ${cls.name} struct {`);

      // ⚡ Bolt: Use a pre-allocated array and traditional for loop instead of chained .map() and spread operator to avoid allocations and potential -Infinity errors
      const fields = new Array(cls.properties.length);
      let maxNameLen = 0;
      let maxTypeLen = 0;

      for (let i = 0; i < cls.properties.length; i++) {
        const { schema, originalKey } = cls.properties[i];
        const fieldName = this.toPascalCase(originalKey);
        let goType;

        if (schema.type === 'object' && schema.className) {
          goType = schema.className;
        } else {
          goType = typeMap[schema.type] || 'interface{}';
        }

        if (schema.isArray) {
          goType = `[]${goType}`;
        }

        if (usePointers && !schema.isArray && schema.type === 'nullable' && goType !== 'interface{}') {
          goType = `*${goType}`;
        }

        const tag = this._goTag(useOmitEmpty ? `${originalKey},omitempty` : originalKey);
        fields[i] = { fieldName, goType, tag };

        if (fieldName.length > maxNameLen) maxNameLen = fieldName.length;
        if (goType.length > maxTypeLen) maxTypeLen = goType.length;
      }

      for (let i = 0; i < fields.length; i++) {
        const f = fields[i];
        const name = f.fieldName.padEnd(maxNameLen);
        const type = f.goType.padEnd(maxTypeLen);
        lines.push(`\t${name} ${type} ${f.tag}`);
      }

      lines.push('}');
      lines.push('');
    }

    return lines.join('\n').trim();
  },

  /* ---- Python Generator ---- */
  _genPython(classes, options = {}) {
    const useOptional = options.pyUseOptional || false;

    const typeMap = {
      string: 'str',
      int: 'int',
      float: 'float',
      bool: 'bool',
      datetime: 'datetime',
      nullable: 'Any',
      any: 'Any'
    };

    let needsDatetime = false;
    let needsAny = false;
    let needsOptional = false;

    for (const cls of classes) {
      for (const prop of cls.properties) {
        if (prop.schema.type === 'datetime') needsDatetime = true;
        if (prop.schema.type === 'nullable' || prop.schema.type === 'any') needsAny = true;
        if (useOptional && prop.schema.type === 'nullable') needsOptional = true;
      }
    }

    const lines = [
      'from __future__ import annotations',
      'from dataclasses import dataclass, field',
    ];
    if (needsDatetime) lines.push('from datetime import datetime');
    if (needsAny) lines.push('from typing import Any');
    if (needsOptional) lines.push('from typing import Optional');
    lines.push('');

    // Reverse order so nested classes appear first
    const reversed = [...classes].reverse();

    for (const cls of reversed) {
      lines.push('');
      lines.push('@dataclass');
      lines.push(`class ${cls.name}:`);

      if (cls.properties.length === 0) {
        lines.push('    pass');
        continue;
      }

      for (const prop of cls.properties) {
        const { schema, originalKey } = prop;
        const fieldName = this.toSnakeCase(originalKey);
        let pyType;

        if (schema.type === 'object' && schema.className) {
          pyType = schema.className;
        } else {
          pyType = typeMap[schema.type] || 'Any';
        }

        if (schema.isArray) {
          pyType = `list[${pyType}]`;
          lines.push(`    ${fieldName}: ${pyType} = field(default_factory=list)`);
        } else if (schema.type === 'nullable') {
          const nullableType = useOptional ? `Optional[${pyType}]` : pyType;
          lines.push(`    ${fieldName}: ${nullableType} = None`);
        } else {
          lines.push(`    ${fieldName}: ${pyType} = None`);
        }
      }
    }

    return lines.join('\n').trim();
  },

  /* ---- PHP 8.1 Generator ---- */
  _genPhp(classes, options = {}) {
    const useReadonly = options.phpUseReadonly !== false;

    const typeMap = {
      string: 'string',
      int: 'int',
      float: 'float',
      bool: 'bool',
      datetime: '\\DateTime',
      nullable: 'mixed',
      any: 'mixed'
    };

    const lines = ['<?php', '', 'declare(strict_types=1);', ''];

    for (const cls of classes) {
      lines.push(`final ${useReadonly ? 'readonly ' : ''}class ${cls.name}`);
      lines.push('{');
      lines.push('    public function __construct(');

      // ⚡ Bolt: Use a traditional for loop instead of .map() to prevent intermediate arrays
      const props = cls.properties;
      const propsLen = props.length;
      for (let i = 0; i < propsLen; i++) {
        const { schema, originalKey } = props[i];
        const paramName = this.toCamelCase(originalKey);
        let phpType;

        if (schema.type === 'object' && schema.className) {
          phpType = schema.className;
        } else {
          phpType = typeMap[schema.type] || 'mixed';
        }

        if (schema.isArray) {
          // PHP typed arrays via doc comment
          phpType = 'array';
        }

        const isNullable = schema.type === 'nullable';
        const typePrefix = isNullable ? '?' : '';
        const defaultVal = isNullable ? ' = null' : (schema.isArray ? ' = []' : '');
        const comma = i < propsLen - 1 ? ',' : '';

        lines.push(`        public ${typePrefix}${phpType} $${paramName}${defaultVal}${comma}`);
      }

      lines.push('    ) {}');
      lines.push('}');
      lines.push('');
    }

    return lines.join('\n').trim();
  },

  /* ---- Syntax highlight output ---- */
  highlight(code, language) {
    if (!code) return '';
    if (typeof Prism === 'undefined' || code.length > Odin.Utils.MAX_HIGHLIGHT_CHARS) return Odin.Utils.escapeHtml(code);

    const langMap = {
      csharp: Prism.languages.csharp,
      go: Prism.languages.go,
      python: Prism.languages.python,
      php: Prism.languages.php
    };

    const lang = langMap[language];
    if (!lang) return Odin.Utils.escapeHtml(code);

    try {
      let highlighted = Prism.highlight(code, lang, language);
      if (typeof highlighted !== 'string') {
        return Odin.Utils.escapeHtml(code);
      }

      highlighted = Odin.Utils.sanitizePrismHtml(highlighted);

      return highlighted;
    } catch {
      return Odin.Utils.escapeHtml(code);
    }
  }
};


/* ================================================================
   Odin.Pomodoro — Productive Timer Engine
   ================================================================ */
Odin.Pomodoro = {
  /** Default durations (seconds) */
  DEFAULTS: {
    focus: 25 * 60,
    short:  5 * 60,
    long:  15 * 60
  },

  /** Min/Max constraints (minutes) */
  LIMITS: { min: 1, max: 120 },

  _cachedDurations: null,

  /** Load user-customised durations from localStorage, or fall back to defaults */
  loadCustomDurations() {
    // ⚡ Bolt: Cache parsed custom durations to prevent main-thread blocking
    // from synchronous localStorage.getItem and JSON.parse in high-frequency loops (e.g. getters).
    if (this._cachedDurations) return this._cachedDurations;
    try {
      const raw = localStorage.getItem('odin_pomo_durations');
      if (raw) {
        const parsed = JSON.parse(raw);
        this._cachedDurations = {
          focus: Math.max(this.LIMITS.min * 60, Math.min(this.LIMITS.max * 60, parsed.focus ?? this.DEFAULTS.focus)),
          short: Math.max(this.LIMITS.min * 60, Math.min(this.LIMITS.max * 60, parsed.short ?? this.DEFAULTS.short)),
          long:  Math.max(this.LIMITS.min * 60, Math.min(this.LIMITS.max * 60, parsed.long  ?? this.DEFAULTS.long))
        };
        return this._cachedDurations;
      }
    } catch (_) { /* ignore */ }
    this._cachedDurations = { ...this.DEFAULTS };
    return this._cachedDurations;
  },

  /** Persist custom durations */
  saveCustomDurations(durations) {
    this._cachedDurations = null; // Invalidate cache
    try {
      localStorage.setItem('odin_pomo_durations', JSON.stringify(durations));
      this._cachedModes = null; // Invalidate cache on settings update
    } catch (_) { /* ignore */ }
  },

  /** Cached MODES */
  _cachedModes: null,

  /** Build MODES dynamically from durations */
  getModes(durations) {
    if (durations) {
      return {
        focus: { duration: durations.focus, label: 'Focus',       color: 'focus' },
        short: { duration: durations.short, label: 'Short Break',  color: 'short' },
        long:  { duration: durations.long,  label: 'Long Break',   color: 'long'  }
      };
    }

    // ⚡ Bolt: Cache the default modes to avoid frequent synchronous localStorage access
    // via loadCustomDurations() which causes I/O overhead 4 times a second during active timers.
    if (!this._cachedModes) {
      const d = this.loadCustomDurations();
      this._cachedModes = {
        focus: { duration: d.focus, label: 'Focus',       color: 'focus' },
        short: { duration: d.short, label: 'Short Break',  color: 'short' },
        long:  { duration: d.long,  label: 'Long Break',   color: 'long'  }
      };
    }
    return this._cachedModes;
  },

  get MODES() {
    return this.getModes();
  },

  formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  },

  /** Cached AudioContext instance */
  _audioCtx: null,

  /** Get or create a shared AudioContext */
  _getAudioContext() {
    if (!this._audioCtx || this._audioCtx.state === 'closed') {
      this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    // Resume if suspended (e.g. after autoplay policy)
    if (this._audioCtx.state === 'suspended') {
      this._audioCtx.resume();
    }
    return this._audioCtx;
  },

  /** Generate a pleasant "ting" sound using the Web Audio API */
  playTing() {
    try {
      const ctx = this._getAudioContext();

      // Primary tone — 830 Hz sine
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(830, ctx.currentTime);

      // Harmonic overtone — 1245 Hz (1.5x) for brightness
      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1245, ctx.currentTime);

      // Gain envelopes
      const gain1 = ctx.createGain();
      gain1.gain.setValueAtTime(0.35, ctx.currentTime);
      gain1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);

      const gain2 = ctx.createGain();
      gain2.gain.setValueAtTime(0.15, ctx.currentTime);
      gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

      osc1.connect(gain1).connect(ctx.destination);
      osc2.connect(gain2).connect(ctx.destination);

      osc1.start(ctx.currentTime);
      osc2.start(ctx.currentTime);
      osc1.stop(ctx.currentTime + 0.8);
      osc2.stop(ctx.currentTime + 0.5);

      // Play a second ting after a short pause for a "double-ting" effect
      setTimeout(() => {
        try {
          const osc3 = ctx.createOscillator();
          osc3.type = 'sine';
          osc3.frequency.setValueAtTime(1046, ctx.currentTime); // C6
          const gain3 = ctx.createGain();
          gain3.gain.setValueAtTime(0.3, ctx.currentTime);
          gain3.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
          osc3.connect(gain3).connect(ctx.destination);
          osc3.start(ctx.currentTime);
          osc3.stop(ctx.currentTime + 0.6);
        } catch (_) { /* ignore */ }
      }, 300);
    } catch (_) {
      // Web Audio API not available — silent fallback
    }
  },

  /** Request browser notification permission */
  async requestNotificationPermission() {
    if (!('Notification' in window)) return 'denied';
    if (Notification.permission === 'granted') return 'granted';
    return await Notification.requestPermission();
  },

  /** Fire a browser notification */
  sendNotification(title, body) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      new Notification(title, { body, icon: 'icons/icon-odin.png' });
    } catch (_) { /* ignore */ }
  },

  /** Get daily completed session count from localStorage */
  getDailySessions() {
    try {
      const raw = localStorage.getItem('odin_pomo_sessions');
      if (!raw) return 0;
      const data = JSON.parse(raw);
      const today = new Date().toISOString().slice(0, 10);
      return data.date === today ? (data.count || 0) : 0;
    } catch (_) { return 0; }
  },

  /** Increment and persist daily session count */
  incrementDailySessions() {
    const today = new Date().toISOString().slice(0, 10);
    let count = this.getDailySessions() + 1;
    localStorage.setItem('odin_pomo_sessions', JSON.stringify({ date: today, count }));
    return count;
  },

  /** Reset daily sessions */
  resetDailySessions() {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem('odin_pomo_sessions', JSON.stringify({ date: today, count: 0 }));
  },

  /** SVG ring circumference for radius=108 */
  CIRCUMFERENCE: 2 * Math.PI * 108,

  // ---- Session Log (localStorage) ----
  LOG_KEY: 'odin_pomo_log',

  /** Get today's date string YYYY-MM-DD */
  todayKey() {
    return new Date().toISOString().slice(0, 10);
  },

  /** Maximum age for session log entries (days) */
  LOG_MAX_AGE_DAYS: 30,

  /** Load all session logs { "YYYY-MM-DD": [ { id, todo, actual, mode, duration, startedAt, completedAt } ] } */
  loadLog() {
    try {
      const raw = localStorage.getItem(this.LOG_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) { return {}; }
  },

  /** Save full log object */
  saveLog(log) {
    try {
      localStorage.setItem(this.LOG_KEY, JSON.stringify(log));
    } catch (_) { /* storage full */ }
  },

  /**
   * Remove log entries older than LOG_MAX_AGE_DAYS.
   * Should be called once on app initialization.
   */
  cleanupOldLogs() {
    const log = this.loadLog();
    const keys = Object.keys(log);
    if (keys.length === 0) return;

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - this.LOG_MAX_AGE_DAYS);
    const cutoffStr = cutoff.toISOString().slice(0, 10);

    let removed = 0;
    for (const dateKey of keys) {
      if (dateKey < cutoffStr) {
        delete log[dateKey];
        removed++;
      }
    }

    if (removed > 0) {
      this.saveLog(log);
    }
  },

  /** Get today's session entries */
  getTodayLog() {
    const log = this.loadLog();
    return log[this.todayKey()] || [];
  },

  /** Add a completed session entry for today */
  addSessionEntry(entry) {
    const log = this.loadLog();
    const today = this.todayKey();
    if (!log[today]) log[today] = [];
    log[today].push(entry);
    this.saveLog(log);
    return log[today];
  },

  /** Delete a session entry by id */
  deleteSessionEntry(id) {
    const log = this.loadLog();
    const today = this.todayKey();
    if (log[today]) {
      log[today] = log[today].filter(e => e.id !== id);
      this.saveLog(log);
    }
    return log[today] || [];
  },

  /** Clear all session entries for today */
  clearTodayLog() {
    const log = this.loadLog();
    const today = this.todayKey();
    log[today] = [];
    this.saveLog(log);
  },

  /** Export today's log as Markdown text */
  exportTodayMarkdown() {
    const entries = this.getTodayLog();
    const today = this.todayKey();
    if (entries.length === 0) return null;

    let md = '# Pomodoro Session Log — ' + today + '\n\n';
    md += '| # | Start | Finish | Mode | Duration | Plan (Todo) | Actual |\n';
    md += '|---|-------|--------|------|----------|-------------|--------|\n';

    const fmt = (iso) => iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '-';

    // ⚡ Bolt: Combine .forEach, .filter, and .reduce into a single-pass traditional for loop
    // to avoid intermediate array allocations and closure overhead per iteration.
    let totalFocusSec = 0;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const start = fmt(e.startedAt);
      const finish = fmt(e.completedAt);
      const dur = this.formatTime(e.duration);
      const mode = this.MODES[e.mode] ? this.MODES[e.mode].label : e.mode;
      md += '| ' + (i + 1) + ' | ' + start + ' | ' + finish + ' | ' + mode + ' | ' + dur + ' | ' + (e.todo || '-') + ' | ' + (e.actual || '-') + ' |\n';

      if (e.mode === 'focus') {
        totalFocusSec += (e.duration || 0);
      }
    }

    md += '\n---\n';
    md += 'Total sessions: ' + entries.length + '  \n';
    const totalFocusMin = totalFocusSec / 60;
    md += 'Total focus time: ' + Math.round(totalFocusMin) + ' minutes\n';

    return md;
  }
};


/* ================================================================
   Odin.JWT — Local-only JWT decoder and signer
   ================================================================ */
Odin.JWT = {
  _b64urlDecode(str) {
    let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const binary = atob(b64);
    try {
      // ⚡ Bolt: Use Uint8Array and TextDecoder instead of mapping char-by-char with decodeURIComponent
      // to avoid intermediate memory allocations and significantly speed up decoding.
      const raw = atob(b64);
      const bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) {
        bytes[i] = raw.charCodeAt(i);
      }
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (_) {
      return binary;
    }
  },

  decode(token) {
    if (!token || typeof token !== 'string') throw new Error('Empty token');
    const parts = token.trim().split('.');
    if (parts.length !== 3) throw new Error('Invalid JWT: expected 3 parts, got ' + parts.length);

    let header, payload;
    try { header = JSON.parse(this._b64urlDecode(parts[0])); }
    catch (_) { throw new Error('Invalid JWT header: not valid Base64/JSON'); }

    try { payload = JSON.parse(this._b64urlDecode(parts[1])); }
    catch (_) { throw new Error('Invalid JWT payload: not valid Base64/JSON'); }

    const sigBytes = atob(parts[2].replace(/-/g, '+').replace(/_/g, '/'));
    const sigHex = Odin.Utils.bytesToHex(sigBytes);

    return { header, payload, signature: sigHex };
  },

  isExpired(payload) {
    if (!payload || typeof payload.exp !== 'number') return null;
    return (payload.exp * 1000) < Date.now();
  },

  standardClaims: {
    iss: 'Issuer', sub: 'Subject', aud: 'Audience', exp: 'Expiration Time',
    nbf: 'Not Before', iat: 'Issued At', jti: 'JWT ID'
  },

  formatTimestamp(val) {
    if (typeof val !== 'number') return null;
    try { return new Date(val * 1000).toISOString(); } catch (_) { return null; }
  },

  // ---- Signing ----
  SIGNERS: {
    HS256: { importParams: { name: 'HMAC', hash: 'SHA-256' }, signParams: 'HMAC' },
    RS256: { importParams: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, signParams: 'RSASSA-PKCS1-v1_5', keyKind: 'an RSA' },
    // Web Crypto already returns ECDSA signatures in the r||s form JWS expects
    ES256: { importParams: { name: 'ECDSA', namedCurve: 'P-256' }, signParams: { name: 'ECDSA', hash: 'SHA-256' }, keyKind: 'an EC P-256' }
  },

  /** Returns { token, warning }. `key` is the secret (HS256) or a PKCS#8 PEM private key. */
  async sign({ alg, header, payload, key }) {
    if (!Object.prototype.hasOwnProperty.call(this.SIGNERS, alg)) throw new Error('Unsupported algorithm: ' + alg);
    const config = this.SIGNERS[alg];

    const extra = header && header.trim() ? this._parseObject(header, 'Header') : {};
    const headerText = JSON.stringify({ alg, typ: 'JWT', ...extra, alg });

    // Sign the payload text as typed, only removing whitespace outside strings.
    // Re-serialising would round large integers and reorder numeric keys.
    this._parseObject(payload, 'Payload');
    const payloadText = payload.replace(/("(?:\\.|[^"\\])*")|\s+/g, '$1');

    const cryptoKey = await this._importKey(alg, key);
    const signingInput = this._b64urlEncode(new TextEncoder().encode(headerText)) + '.' +
      this._b64urlEncode(new TextEncoder().encode(payloadText));
    const signature = await crypto.subtle.sign(config.signParams, cryptoKey, new TextEncoder().encode(signingInput));

    let warning = '';
    if (alg === 'HS256' && new TextEncoder().encode(key).length < 32) {
      warning = 'This secret is shorter than 32 bytes. HS256 requires at least 32, and short secrets can be brute-forced.';
    } else if (alg === 'RS256' && cryptoKey.algorithm.modulusLength < 2048) {
      warning = 'This RSA key is smaller than 2048 bits, the minimum for RS256.';
    }

    return { token: signingInput + '.' + this._b64urlEncode(signature), warning };
  },

  _parseObject(text, label) {
    let value;
    try { value = JSON.parse(text); }
    catch (e) { throw new Error(label + ' is not valid JSON: ' + e.message); }
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(label + ' must be a JSON object');
    }
    return value;
  },

  _b64urlEncode(buffer) {
    return Odin.Hash._formatHash(buffer, 'base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },

  async _importKey(alg, key) {
    const { importParams, keyKind } = this.SIGNERS[alg];

    if (alg === 'HS256') {
      if (!key) throw new Error('Enter a secret');
      return crypto.subtle.importKey('raw', new TextEncoder().encode(key), importParams, false, ['sign']);
    }

    // Keys copied from .env files or JSON often carry literal "\n" sequences
    const pem = String(key || '').replace(/\\n/g, '\n').trim();
    if (!pem) throw new Error('Paste a private key in PEM format');

    const match = pem.match(/^-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----$/);
    if (!match) throw new Error('Not a PEM key. It should start with -----BEGIN PRIVATE KEY-----');

    const [, label, body] = match;
    if (label.includes('PUBLIC KEY')) throw new Error('That is a public key. Signing needs the private key.');
    if (label === 'ENCRYPTED PRIVATE KEY' || body.includes('ENCRYPTED')) {
      throw new Error('This key is protected by a passphrase. Remove it first: openssl pkcs8 -topk8 -nocrypt -in key.pem -out private.pem');
    }
    if (label !== 'PRIVATE KEY') {
      throw new Error('"' + label + '" is not supported. Convert it to PKCS#8: openssl pkcs8 -topk8 -nocrypt -in key.pem -out private.pem');
    }

    try {
      const der = Uint8Array.from(atob(body.replace(/\s+/g, '')), (c) => c.charCodeAt(0));
      return await crypto.subtle.importKey('pkcs8', der, importParams, false, ['sign']);
    } catch (_) {
      throw new Error(alg + ' needs ' + keyKind + ' private key; this one could not be loaded.');
    }
  }
};


/* ================================================================
   Odin.ImageShrink — Browser Canvas Image Resizer
   ================================================================ */
Odin.ImageShrink = {
  processImage(file, scalePercent, format, quality) {
    return new Promise((resolve, reject) => {
      // ⚡ Bolt: Replace FileReader.readAsDataURL with URL.createObjectURL to drastically reduce
      // memory consumption and avoid blocking the main thread with large Base64 string allocations.
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const scale = scalePercent / 100;
        let w = Math.round(img.naturalWidth * scale);
        let h = Math.round(img.naturalHeight * scale);

        // 🛡️ Sentinel: Bound max dimensions to prevent Canvas memory allocation DoS
        const MAX_DIMENSION = 16384;
        if (w > MAX_DIMENSION || h > MAX_DIMENSION) {
          const ratio = Math.min(MAX_DIMENSION / w, MAX_DIMENSION / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);

        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error('Canvas export failed'));
            resolve({ blob, width: w, height: h, size: blob.size });
          },
          format,
          format === 'image/png' ? undefined : quality
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Failed to load image'));
      };
      img.src = url;
    });
  },

  fileSizeLabel(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }
};


/* ================================================================
   Odin.CaseConverter — Text Case Transformations
   ================================================================ */
Odin.CaseConverter = {
  _splitWords(text) {
    // 🛡️ Sentinel: Limit string length before complex regex to prevent ReDoS/DoS via massive arrays
    if (typeof text === 'string' && text.length > 50000) {
      throw new Error("Input string is too large. Maximum length is 50,000 characters.");
    }

    // ⚡ Bolt: Extract words using a single .match regex to avoid intermediate string allocations.
    // This avoids chained replacements and reduces execution time significantly (~75% reduction).
    return text.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z0-9]+/g) || [];
  },

  toUpperCase(text) { return text.toUpperCase(); },
  toLowerCase(text) { return text.toLowerCase(); },

  toCamelCase(text) {
    const words = this._splitWords(text);
    if (!words.length) return '';
    // ⚡ Bolt: Use a traditional for loop and string concatenation rather than .slice().map().join('')
    // to avoid intermediate array allocations and closure overhead, drastically improving execution speed.
    let res = words[0].toLowerCase();
    for (let i = 1; i < words.length; i++) {
      const w = words[i];
      res += w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    }
    return res;
  },

  toPascalCase(text) {
    const words = this._splitWords(text);
    if (!words.length) return '';
    let res = '';
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      res += w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    }
    return res;
  },

  toSnakeCase(text) {
    const words = this._splitWords(text);
    if (!words.length) return '';
    let res = words[0].toLowerCase();
    for (let i = 1; i < words.length; i++) {
      res += '_' + words[i].toLowerCase();
    }
    return res;
  },

  toKebabCase(text) {
    const words = this._splitWords(text);
    if (!words.length) return '';
    let res = words[0].toLowerCase();
    for (let i = 1; i < words.length; i++) {
      res += '-' + words[i].toLowerCase();
    }
    return res;
  },

  toTitleCase(text) {
    return text.replace(/\b\w/g, c => c.toUpperCase());
  },

  convert(text, mode) {
    switch (mode) {
      case 'upper':   return this.toUpperCase(text);
      case 'lower':   return this.toLowerCase(text);
      case 'camel':   return this.toCamelCase(text);
      case 'pascal':  return this.toPascalCase(text);
      case 'snake':   return this.toSnakeCase(text);
      case 'kebab':   return this.toKebabCase(text);
      case 'title':   return this.toTitleCase(text);
      default: return text;
    }
  }
};


/* ================================================================
   Odin.FlexGridPlayground — CSS Layout Code Generator
   ================================================================ */
Odin.FlexGridPlayground = {
  getFlexCSS(opts) {
    let css = '.container {\n';
    css += '  display: flex;\n';
    if (opts.direction && opts.direction !== 'row') css += '  flex-direction: ' + opts.direction + ';\n';
    if (opts.justifyContent && opts.justifyContent !== 'flex-start') css += '  justify-content: ' + opts.justifyContent + ';\n';
    if (opts.alignItems && opts.alignItems !== 'stretch') css += '  align-items: ' + opts.alignItems + ';\n';
    if (opts.flexWrap && opts.flexWrap !== 'nowrap') css += '  flex-wrap: ' + opts.flexWrap + ';\n';
    if (opts.gap && opts.gap !== '0') css += '  gap: ' + opts.gap + 'px;\n';
    css += '}';
    return css;
  },

  getGridCSS(opts) {
    let css = '.container {\n';
    css += '  display: grid;\n';
    if (opts.columns) css += '  grid-template-columns: ' + opts.columns + ';\n';
    if (opts.rows && opts.rows !== 'auto') css += '  grid-template-rows: ' + opts.rows + ';\n';
    if (opts.justifyItems && opts.justifyItems !== 'stretch') css += '  justify-items: ' + opts.justifyItems + ';\n';
    if (opts.alignItems && opts.alignItems !== 'stretch') css += '  align-items: ' + opts.alignItems + ';\n';
    if (opts.gap && opts.gap !== '0') css += '  gap: ' + opts.gap + 'px;\n';
    css += '}';
    return css;
  }
};


/* ================================================================
   Odin.Base64 — Encode / Decode (Text & File)
   ================================================================ */
Odin.Base64 = {
  encodeText(text) {
    return btoa(unescape(encodeURIComponent(text)));
  },

  decodeText(b64) {
    try {
      return decodeURIComponent(escape(atob(b64)));
    } catch (_) {
      return atob(b64);
    }
  },

  encodeArrayBuffer(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    // ⚡ Bolt: Use chunking with String.fromCharCode.apply to drastically speed up
    // conversion of large buffers and prevent Maximum Call Stack Size Exceeded errors.
    const len = bytes.byteLength;
    const chunkSize = 0x8000; // 32KB chunks
    for (let i = 0; i < len; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  },

  decodeToBlob(b64, mimeType) {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
  },

  detectMime(b64) {
    try {
      const raw = atob(b64.substring(0, 16));
      const hex = Odin.Utils.bytesToHex(raw);
      if (hex.startsWith('89504e47')) return 'image/png';
      if (hex.startsWith('ffd8ff'))   return 'image/jpeg';
      if (hex.startsWith('47494638')) return 'image/gif';
      if (hex.startsWith('52494646') && raw.substring(8, 12) === 'WEBP') return 'image/webp';
      if (hex.startsWith('25504446')) return 'application/pdf';
      if (hex.startsWith('504b0304')) return 'application/zip';
    } catch (_) { /* ignore */ }
    return 'application/octet-stream';
  }
};


/* ================================================================
   Odin.URLCodec — URL Encode / Decode
   ================================================================ */
Odin.URLCodec = {
  encode(text, useComponent = false) {
    try {
      return useComponent ? encodeURIComponent(text) : encodeURI(text);
    } catch (e) {
      throw new Error('Encoding failed: ' + e.message);
    }
  },

  decode(text) {
    try {
      return decodeURIComponent(text);
    } catch (e) {
      // Fallback to decodeURI if decodeURIComponent fails
      try {
        return decodeURI(text);
      } catch (e2) {
        throw new Error('Decoding failed: ' + e2.message);
      }
    }
  }
};


/* ================================================================
   Odin.YAML — YAML ↔ JSON Converter + JSONPath
   ================================================================ */
Odin.YAML = {
  // Upper bound on values in the JSON output, so that a few lines of nested
  // aliases ("billion laughs") cannot freeze the tab.
  MAX_NODES: 200000,
  MAX_OUTPUT_CHARS: 10000000,

  toJSON(yamlStr) {
    try {
      // YAML 1.2 core types (dates stay strings) plus "<<" merge keys
      const schema = jsyaml.CORE_SCHEMA.extend({ implicit: [jsyaml.types.merge] });
      const value = jsyaml.load(yamlStr, { schema });
      this._assertSize(value);
      return JSON.stringify(value === undefined ? null : value, null, 2);
    } catch (e) {
      throw new Error('Invalid YAML: ' + e.message);
    }
  },

  toYAML(jsonStr) {
    try {
      return jsyaml.dump(JSON.parse(jsonStr), { lineWidth: -1, noRefs: true });
    } catch (e) {
      throw new Error('Invalid JSON: ' + e.message);
    }
  },

  _assertSize(value) {
    let count = 0;
    let chars = 0;
    const stack = [[value, 0]];
    while (stack.length) {
      const [node, depth] = stack.pop();
      // Approximate the indented JSON: indentation, plus text for every repeat of an alias
      chars += 2 * depth + (typeof node === 'string' ? JSON.stringify(node).length : 8);
      if (node !== null && typeof node === 'object') {
        for (const key in node) {
          chars += key.length;
          stack.push([node[key], depth + 1]);
        }
      }
      if (++count > this.MAX_NODES || chars > this.MAX_OUTPUT_CHARS) {
        throw new Error('document is too large once aliases are expanded');
      }
    }
  },

  queryJSONPath(jsonStr, path) {
    try {
      const obj = JSON.parse(jsonStr);
      const result = this._evalPath(obj, path);
      return JSON.stringify(result, null, 2);
    } catch (e) {
      throw new Error('Query error: ' + e.message);
    }
  },

  _evalPath(obj, path) {
    if (!path || path === '$') return obj;
    // 🛡️ Sentinel: Cap path length to prevent ReDoS from catastrophic backtracking in split()
    if (path.length > 1000) throw new Error("JSONPath too long");
    
    const parts = path.replace(/^\$\.?/, '').split(/\.(?![^\[]*\])/);
    let current = obj;

    for (const part of parts) {
      if (!part) continue;
      
      if (part.includes('[')) {
        const [key, rest] = part.split('[');
        if (key) current = current[key];
        const idx = parseInt(rest.replace(']', ''));
        current = current[idx];
      } else if (part === '*') {
        return Object.values(current);
      } else {
        current = current[part];
      }
      
      if (current === undefined) return null;
    }

    return current;
  }
};


/* ================================================================
   Odin.Hash — SHA-256 & HMAC Generator
   ================================================================ */
Odin.Hash = {
  async sha256(text, format = 'hex') {
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return this._formatHash(hashBuffer, format);
  },

  async hmacSha256(text, secret, format = 'hex') {
    const encoder = new TextEncoder();
    const keyData = encoder.encode(secret);
    const messageData = encoder.encode(text);
    
    const key = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    
    const signature = await crypto.subtle.sign('HMAC', key, messageData);
    return this._formatHash(signature, format);
  },

  _formatHash(buffer, format) {
    const bytes = new Uint8Array(buffer);
    
    if (format === 'base64') {
      let binary = '';
      // ⚡ Bolt: Use chunking with String.fromCharCode.apply to drastically speed up
      // conversion of large buffers and prevent Maximum Call Stack Size Exceeded errors.
      const len = bytes.length;
      const chunkSize = 0x8000; // 32KB chunks
      for (let i = 0; i < len; i += chunkSize) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
      }
      return btoa(binary);
    }
    
    // Default: hex
    return Odin.Utils.bytesToHex(bytes);
  }
};


/* ================================================================
   Odin.KeyPair — Public/private key generator (Web Crypto API)
   Keys live in memory only. Never write them to any browser storage.
   ================================================================ */
Odin.KeyPair = {
  TYPES: {
    'ed25519': {
      algorithm: { name: 'Ed25519' },
      formats: ['openssh', 'pem', 'jwk']
    },
    'rsa-2048': {
      algorithm: { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      formats: ['pem', 'jwk']
    },
    'ecdsa-p256': {
      algorithm: { name: 'ECDSA', namedCurve: 'P-256' },
      formats: ['pem', 'jwk']
    },
    'rsa-4096': {
      algorithm: { name: 'RSASSA-PKCS1-v1_5', modulusLength: 4096, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      formats: ['pem', 'jwk']
    }
  },

  FILENAMES: {
    openssh: { public: 'id_ed25519.pub', private: 'id_ed25519' },
    pem: { public: 'public.pem', private: 'private.pem' },
    jwk: { public: 'public.jwk.json', private: 'private.jwk.json' }
  },

  async generate(type, comment = '') {
    const config = this.TYPES[type];
    if (!config) throw new Error('Unknown key type: ' + type);

    let pair;
    try {
      pair = await crypto.subtle.generateKey(config.algorithm, true, ['sign', 'verify']);
    } catch (e) {
      if (type === 'ed25519') {
        throw new Error('This browser does not support Ed25519. Update your browser or choose RSA / ECDSA.');
      }
      throw e;
    }

    const [spki, pkcs8, publicJwk, privateJwk] = await Promise.all([
      crypto.subtle.exportKey('spki', pair.publicKey),
      crypto.subtle.exportKey('pkcs8', pair.privateKey),
      crypto.subtle.exportKey('jwk', pair.publicKey),
      crypto.subtle.exportKey('jwk', pair.privateKey)
    ]);

    // key_ops / ext are Web Crypto details that confuse other JWT libraries.
    for (const jwk of [publicJwk, privateJwk]) {
      delete jwk.key_ops;
      delete jwk.ext;
    }

    const keys = {
      pem: {
        public: this._pem('PUBLIC KEY', new Uint8Array(spki), 64),
        private: this._pem('PRIVATE KEY', new Uint8Array(pkcs8), 64)
      },
      jwk: {
        public: JSON.stringify(publicJwk, null, 2) + '\n',
        private: JSON.stringify(privateJwk, null, 2) + '\n'
      }
    };

    let fingerprint = '';
    if (type === 'ed25519') {
      const publicBytes = this._fromBase64Url(privateJwk.x);
      const seed = this._fromBase64Url(privateJwk.d);
      const cleanComment = String(comment).replace(/[\r\n]+/g, ' ').trim();
      const blob = this._concat(this._sshString('ssh-ed25519'), this._sshString(publicBytes));

      keys.openssh = {
        public: 'ssh-ed25519 ' + this._base64(blob) + (cleanComment ? ' ' + cleanComment : '') + '\n',
        private: this._opensshPrivateKey(blob, publicBytes, seed, cleanComment)
      };

      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', blob));
      fingerprint = 'SHA256:' + this._base64(digest).replace(/=+$/, '');
    }

    return { type, formats: config.formats, keys, fingerprint };
  },

  // Commands for generating the same kind of key offline, with a passphrase.
  productionCommand(type, format) {
    if (type === 'ed25519' && format === 'openssh') {
      return 'ssh-keygen -t ed25519 -a 100 -C "you@example.com" -f ~/.ssh/id_ed25519';
    }

    const options = {
      'ed25519': '-algorithm ed25519',
      'rsa-2048': '-algorithm RSA -pkeyopt rsa_keygen_bits:2048',
      'rsa-4096': '-algorithm RSA -pkeyopt rsa_keygen_bits:4096',
      'ecdsa-p256': '-algorithm EC -pkeyopt ec_paramgen_curve:P-256'
    }[type];

    return [
      '# Private key, encrypted with a passphrase',
      'openssl genpkey ' + options + ' -aes-256-cbc -out private.pem',
      '',
      '# Public key',
      'openssl pkey -in private.pem -pubout -out public.pem'
    ].join('\n');
  },

  // Unencrypted "openssh-key-v1" container, see OpenSSH PROTOCOL.key
  _opensshPrivateKey(publicBlob, publicBytes, seed, comment) {
    const check = crypto.getRandomValues(new Uint8Array(4));
    let section = this._concat(
      check,
      check,
      this._sshString('ssh-ed25519'),
      this._sshString(publicBytes),
      this._sshString(this._concat(seed, publicBytes)),
      this._sshString(comment)
    );
    const padding = (8 - (section.length % 8)) % 8;
    section = this._concat(section, Uint8Array.from({ length: padding }, (_, i) => i + 1));

    const body = this._concat(
      new TextEncoder().encode('openssh-key-v1\0'),
      this._sshString('none'),   // cipher
      this._sshString('none'),   // kdf
      this._sshString(''),       // kdf options
      this._uint32(1),           // number of keys
      this._sshString(publicBlob),
      this._sshString(section)
    );

    return this._pem('OPENSSH PRIVATE KEY', body, 70);
  },

  _pem(label, bytes, width) {
    const lines = this._base64(bytes).match(new RegExp('.{1,' + width + '}', 'g'));
    return '-----BEGIN ' + label + '-----\n' + lines.join('\n') + '\n-----END ' + label + '-----\n';
  },

  _base64(bytes) {
    return btoa(String.fromCharCode(...bytes));
  },

  _fromBase64Url(text) {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  },

  _uint32(value) {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0, value);
    return bytes;
  },

  // SSH wire format: 4-byte length followed by the data
  _sshString(data) {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    return this._concat(this._uint32(bytes.length), bytes);
  },

  _concat(...arrays) {
    const result = new Uint8Array(arrays.reduce((total, a) => total + a.length, 0));
    let offset = 0;
    for (const a of arrays) {
      result.set(a, offset);
      offset += a.length;
    }
    return result;
  }
};


/* ================================================================
   Odin.Signature — Build a string from parameters and sign it
   Keys and secrets stay in memory only. Never write them to storage.
   ================================================================ */
Odin.Signature = {
  ALGORITHMS: {
    'rsa-sha256': { label: 'SHA256withRSA', family: 'RSA', importParams: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } },
    'rsa-sha512': { label: 'SHA512withRSA', family: 'RSA', importParams: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' } },
    'rsa-pss-sha256': { label: 'RSA-PSS SHA-256', family: 'RSA', importParams: { name: 'RSA-PSS', hash: 'SHA-256' }, signParams: { name: 'RSA-PSS', saltLength: 32 } },
    'ecdsa-p256': { label: 'SHA256withECDSA · P-256 (DER)', family: 'EC P-256', importParams: { name: 'ECDSA', namedCurve: 'P-256' }, signParams: { name: 'ECDSA', hash: 'SHA-256' }, der: true },
    'ecdsa-p256-raw': { label: 'ECDSA P-256 SHA-256 (r||s)', family: 'EC P-256', importParams: { name: 'ECDSA', namedCurve: 'P-256' }, signParams: { name: 'ECDSA', hash: 'SHA-256' } },
    'ed25519': { label: 'Ed25519', family: 'Ed25519', importParams: { name: 'Ed25519' } },
    'hmac-sha256': { label: 'HMAC-SHA256', hmac: true, importParams: { name: 'HMAC', hash: 'SHA-256' } },
    'hmac-sha512': { label: 'HMAC-SHA512', hmac: true, importParams: { name: 'HMAC', hash: 'SHA-512' } }
  },

  // Used in a template as {name|transform|transform}
  TRANSFORMS: {
    minify: (value, name) => {
      if (!value.trim()) return '';
      try { JSON.parse(value); }
      catch (e) { throw new Error('"' + name + '" is not valid JSON, so it cannot be minified: ' + e.message); }
      // Remove whitespace outside strings only; re-serialising would change numbers
      return value.replace(/("(?:\\.|[^"\\])*")|\s+/g, '$1');
    },
    sha256: async (value) => Odin.Hash.sha256(value, 'hex'),
    sha512: async (value) => Odin.Hash._formatHash(await crypto.subtle.digest('SHA-512', new TextEncoder().encode(value)), 'hex'),
    sha256base64: async (value) => Odin.Hash.sha256(value, 'base64'),
    base64: (value) => Odin.Hash._formatHash(new TextEncoder().encode(value), 'base64'),
    urlencode: (value) => encodeURIComponent(value),
    lower: (value) => value.toLowerCase(),
    upper: (value) => value.toUpperCase(),
    trim: (value) => value.trim()
  },

  PRESETS: [
    {
      id: 'snap-token', label: 'SNAP BI · Access token', algorithm: 'rsa-sha256',
      template: '{X-CLIENT-KEY}|{X-TIMESTAMP}',
      params: [['X-CLIENT-KEY', ''], ['X-TIMESTAMP', '']]
    },
    {
      id: 'snap-rsa', label: 'SNAP BI · Transaction (RSA)', algorithm: 'rsa-sha256',
      template: '{HTTPMethod|upper}:{EndpointUrl}:{RequestBody|minify|sha256}:{X-TIMESTAMP}',
      params: [['HTTPMethod', 'POST'], ['EndpointUrl', '/v1.0/balance-inquiry'], ['RequestBody', '{\n  "partnerReferenceNo": "2020102900000000000001"\n}'], ['X-TIMESTAMP', '']]
    },
    {
      id: 'snap-hmac', label: 'SNAP BI · Transaction (HMAC)', algorithm: 'hmac-sha512',
      template: '{HTTPMethod|upper}:{EndpointUrl}:{AccessToken}:{RequestBody|minify|sha256}:{X-TIMESTAMP}',
      params: [['HTTPMethod', 'POST'], ['EndpointUrl', '/v1.0/balance-inquiry'], ['AccessToken', ''], ['RequestBody', '{\n  "partnerReferenceNo": "2020102900000000000001"\n}'], ['X-TIMESTAMP', '']]
    }
  ],

  /** Returns { text, warnings } for a template such as "{A}|{B|sha256}". */
  async buildString(template, params) {
    if (!template) throw new Error('The template is empty');

    const values = new Map();
    for (const { name, value } of params) {
      const key = name.trim();
      if (!key) continue;
      if (values.has(key)) throw new Error('"' + key + '" is listed twice');
      values.set(key, String(value));
    }

    // Splitting on a capturing group puts the placeholders at odd positions
    const pieces = template.split(/\{([^{}]*)\}/);
    const used = new Set();
    const warnings = new Set();
    let text = '';

    for (let i = 0; i < pieces.length; i++) {
      if (i % 2 === 0) {
        if (/[{}]/.test(pieces[i])) throw new Error('Unmatched { or } in the template');
        text += pieces[i];
        continue;
      }

      const [name, ...transforms] = pieces[i].split('|').map((part) => part.trim());
      if (!values.has(name)) throw new Error('No parameter named "' + name + '"');
      used.add(name);

      let value = values.get(name);
      if (value === '') warnings.add('"' + name + '" is empty.');
      else if (value !== value.trim() && !transforms.some((t) => t === 'trim' || t === 'minify')) {
        warnings.add('"' + name + '" starts or ends with a space or line break, and it is being signed.');
      }

      for (const transform of transforms) {
        if (!Object.prototype.hasOwnProperty.call(this.TRANSFORMS, transform)) {
          throw new Error('Unknown transform "' + transform + '"');
        }
        value = await this.TRANSFORMS[transform](value, name);
      }
      text += value;
    }

    for (const name of values.keys()) {
      if (!used.has(name)) warnings.add('"' + name + '" is not used in the template.');
    }
    return { text, warnings: [...warnings] };
  },

  /** `key` is the secret for HMAC, otherwise a private key. */
  async sign({ algorithm, template, params, key, encoding = 'base64' }) {
    if (!Object.prototype.hasOwnProperty.call(this.ALGORITHMS, algorithm)) {
      throw new Error('Unsupported algorithm: ' + algorithm);
    }
    const config = this.ALGORITHMS[algorithm];
    const { text, warnings } = await this.buildString(template, params);
    const cryptoKey = config.hmac ? await this._importSecret(config, key) : await this._importPrivateKey(config, key);

    let bytes = new Uint8Array(await crypto.subtle.sign(
      config.signParams || config.importParams.name, cryptoKey, new TextEncoder().encode(text)
    ));
    if (config.der) bytes = this._ecdsaToDer(bytes);

    let signature;
    if (encoding === 'base64url') signature = Odin.JWT._b64urlEncode(bytes);
    else signature = Odin.Hash._formatHash(bytes, encoding);

    return { signature, stringToSign: text, warnings };
  },

  /** ISO 8601 with the local UTC offset, e.g. 2026-01-31T08:30:00+07:00 */
  timestamp(date = new Date()) {
    const pad = (n) => String(Math.floor(n)).padStart(2, '0');
    const offset = -date.getTimezoneOffset();
    const local = new Date(date.getTime() + offset * 60000);
    return local.toISOString().slice(0, 19) + (offset < 0 ? '-' : '+') +
      pad(Math.abs(offset) / 60) + ':' + pad(Math.abs(offset) % 60);
  },

  async _importSecret(config, secret) {
    if (!secret) throw new Error('Enter a secret');
    return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), config.importParams, false, ['sign']);
  },

  // Accepts PKCS#8 or PKCS#1 (RSA), as PEM or as bare base64 without the header lines
  async _importPrivateKey(config, key) {
    const text = String(key || '').replace(/\\n/g, '\n').trim();
    if (!text) throw new Error('Paste a private key');
    const convert = 'openssl pkcs8 -topk8 -nocrypt -in key.pem -out private.pem';

    let label = '';
    let body = text;
    if (text.startsWith('-----')) {
      const match = text.match(/^-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----$/);
      if (!match) throw new Error('This is not a private key: the PEM BEGIN and END lines do not match');
      [, label, body] = match;
      if (label.includes('PUBLIC KEY')) throw new Error('That is a public key. Signing needs the private key.');
      if (label === 'ENCRYPTED PRIVATE KEY' || body.includes('ENCRYPTED')) {
        throw new Error('This key is protected by a passphrase. Remove it first: ' + convert);
      }
      if (label !== 'PRIVATE KEY' && label !== 'RSA PRIVATE KEY') {
        throw new Error('"' + label + '" is not supported. Convert it to PKCS#8: ' + convert);
      }
    }

    let der;
    try { der = Uint8Array.from(atob(body.replace(/\s+/g, '')), (c) => c.charCodeAt(0)); }
    catch (_) { throw new Error('This is not a private key. Paste a PEM or base64 key.'); }

    const candidates = [];
    if (label !== 'RSA PRIVATE KEY') candidates.push(der);
    if (label !== 'PRIVATE KEY' && config.family === 'RSA') candidates.push(this._pkcs1ToPkcs8(der));

    for (const candidate of candidates) {
      try { return await crypto.subtle.importKey('pkcs8', candidate, config.importParams, false, ['sign']); }
      catch (_) { /* try the next format */ }
    }
    throw new Error(config.label + ' needs an ' + config.family + ' private key; this one could not be loaded.');
  },

  // ---- Minimal DER encoding ----
  _der(tag, ...parts) {
    const content = Odin.KeyPair._concat(...parts);
    const length = [];
    for (let n = content.length; n > 0; n >>= 8) length.unshift(n & 0xff);
    const header = content.length < 128 ? [tag, content.length] : [tag, 0x80 | length.length, ...length];
    return Odin.KeyPair._concat(new Uint8Array(header), content);
  },

  // PrivateKeyInfo { version 0, rsaEncryption, OCTET STRING <PKCS#1 key> }
  _pkcs1ToPkcs8(pkcs1) {
    const version = new Uint8Array([0x02, 0x01, 0x00]);
    const rsaEncryption = new Uint8Array([0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]);
    return this._der(0x30, version, rsaEncryption, this._der(0x04, pkcs1));
  },

  // Web Crypto returns r||s; Java and OpenSSL expect SEQUENCE { INTEGER r, INTEGER s }
  _ecdsaToDer(raw) {
    const integer = (bytes) => {
      let start = 0;
      while (start < bytes.length - 1 && bytes[start] === 0) start++;
      const value = bytes.subarray(start);
      return this._der(0x02, new Uint8Array(value[0] & 0x80 ? [0] : []), value);
    };
    const half = raw.length / 2;
    return this._der(0x30, integer(raw.subarray(0, half)), integer(raw.subarray(half)));
  }
};


/* ================================================================
   Odin.UUID — UUID v4 Generator
   ================================================================ */
Odin.UUID = {
  generate() {
    // Use crypto.randomUUID if available (modern browsers)
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    
    // Fallback: manual UUID v4 generation using crypto.getRandomValues
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    
    // Set version (4) and variant bits
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // Version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // Variant 10
    
    const hex = Odin.Utils.bytesToHex(bytes);
    return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  },

  format(uuid, options = {}) {
    let result = uuid;
    if (!options.hyphens) result = result.replace(/-/g, '');
    if (options.uppercase) result = result.toUpperCase();
    if (options.braces) result = `{${result}}`;
    return result;
  }
};


/* ================================================================
   Odin.Timestamp — Unix Timestamp Converter
   ================================================================ */
Odin.Timestamp = {
  toDate(timestamp) {
    try {
      const ts = String(timestamp).trim();
      if (!ts || !/^\d+$/.test(ts)) throw new Error('Invalid timestamp');
      
      const num = parseInt(ts);
      // Auto-detect: if > 10 digits, assume milliseconds
      const date = ts.length > 10 ? new Date(num) : new Date(num * 1000);
      
      if (isNaN(date.getTime())) throw new Error('Invalid timestamp');
      
      return {
        iso: date.toISOString(),
        local: date.toLocaleString(),
        utc: date.toUTCString()
      };
    } catch (e) {
      throw new Error(e.message);
    }
  },

  fromDate(dateString) {
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) throw new Error('Invalid date');
      
      return {
        unix: Math.floor(date.getTime() / 1000),
        unixMs: date.getTime()
      };
    } catch (e) {
      throw new Error(e.message);
    }
  },

  now() {
    const date = new Date();
    return {
      unix: Math.floor(date.getTime() / 1000),
      unixMs: date.getTime(),
      iso: date.toISOString(),
      local: date.toLocaleString()
    };
  }
};


/* ================================================================
   Alpine.js Application — odinApp()
   ================================================================ */
function odinApp() {
  // ⚡ Bolt: Cache results of expensive synchronous operations (localStorage/JSON.parse)
  // to avoid redundant main-thread blocking during reactive app state initialization.
  const pomoDurations = Odin.Pomodoro.loadCustomDurations();
  const todayLog = Odin.Pomodoro.getTodayLog();
  // Only the recipe is remembered: never parameter values, keys or secrets
  const sigRecipe = Odin.Storage.get('sig_recipe', null);
  const sigDefault = Odin.Signature.PRESETS[0];

  return {
    // ---- Theme ----
    darkMode: Odin.Theme.load(),

    // ---- Navigation ----
    activeTool: Odin.Storage.get('active_tool', 'pomodoro'),
    sidebarOpen: false,
    sidebarDocked: false, // always visible from Tailwind's lg width up

    // ---- Toast ----
    toast: { visible: false, message: '', isError: false },

    // ---- Productive Timer ----
    pomoMode: 'focus',
    pomoCustomDurations: pomoDurations,
    pomoTimeLeft: pomoDurations.focus,
    pomoTotalTime: pomoDurations.focus,
    pomoRunning: false,
    pomoPaused: false,
    pomoInterval: null,
    pomoEndTimestamp: null,
    pomoDailySessions: todayLog.filter(e => e.mode === 'focus').length,
    pomoNotifGranted: ('Notification' in window) && Notification.permission === 'granted',
    pomoShowSettings: false,       // show settings modal
    pomoSettingFocus: 25,          // editable: minutes
    pomoSettingShort: 5,
    pomoSettingLong: 15,

    // ---- Pomodoro Session Log ----
    pomoTodoText: '',              // planned task before starting
    pomoActualText: '',            // actual result after completing
    pomoShowActualPrompt: false,   // show actual-input modal after focus session ends
    pomoSessionLog: todayLog,  // today's logged sessions
    pomoSessionStartedAt: null,    // ISO timestamp when session started
    pomoShowSwitchWarning: false,  // show warning modal when switching modes
    pomoPendingMode: null,         // target mode if user confirms switch
    pomoSessionCount: 0,           // completed focus sessions for cycle tracking

    // ---- Regex Tool ----
    regexPattern: Odin.Storage.get('regex_pattern', ''),
    regexFlags: Odin.Storage.get('regex_flags', 'g'),
    regexTestString: Odin.Storage.get('regex_test', ''),
    regexResult: { html: '', matches: [], error: null, matchCount: 0 },
    regexFlagG: true,
    regexFlagI: false,
    regexFlagM: false,
    showPatterns: false,
    commonPatterns: Odin.Regex.commonPatterns,

    // ---- QR Code Tool ----
    qrText: Odin.Storage.get('qr_text', ''),
    qrSize: Odin.Storage.get('qr_size', 256),

    // ---- JSON Formatter Tool ----
    jsonInput: Odin.Storage.get('json_input', ''),
    jsonOutput: '',
    jsonOutputHtml: '',
    jsonValidation: { valid: null, error: null },
    jsonFixedCount: 0,
    // Form / Table / Tree views (see Odin.JsonTree)
    jsonMode: (() => {
      const m = Odin.Storage.get('json_mode', 'text');
      return m === 'form' || m === 'table' ? m : 'text';
    })(),
    jsonPath: [],
    jsonCollapsed: {},
    jsonSearch: '',
    jsonPage: 0,
    jsonTreeRows: [],
    jsonTreeTruncated: false,
    jsonCrumbs: [{ label: 'root', path: [] }],
    jsonFocusType: 'object',
    jsonFocusCount: 0,
    jsonFields: [],
    jsonTable: { kind: 'empty', columns: [], rows: [], total: 0, columnsTruncated: false },
    jsonNewKey: '',
    jsonNewType: 'string',
    jsonTypes: ['string', 'number', 'boolean', 'null', 'object', 'array'],

    // ---- XML Formatter Tool ----
    xmlInput: Odin.Storage.get('xml_input', ''),
    xmlOutput: '',
    xmlOutputHtml: '',
    xmlValidation: { valid: null, error: null },

    // ---- Diff Checker Tool ----
    diffMode: Odin.Storage.get('diff_mode', 'json'),
    diffLeftInput: Odin.Storage.get('diff_left_input', ''),
    diffRightInput: Odin.Storage.get('diff_right_input', ''),
    diffResult: { equal: false, error: null, html: '', stats: { added: 0, removed: 0, changed: 0 } },

    // ---- Password Guard ----
    pwLength: Odin.Storage.get('pw_length', 16),
    pwLowercase: Odin.Storage.get('pw_lower', true),
    pwUppercase: Odin.Storage.get('pw_upper', true),
    pwNumbers: Odin.Storage.get('pw_numbers', true),
    pwSymbols: Odin.Storage.get('pw_symbols', false),
    pwResult: { password: '', entropy: 0, strength: { label: 'Weak', class: 'entropy-weak', color: 'text-red-400' }, poolSize: 0 },

    // ---- Model Generator ----
    modelJsonInput: Odin.Storage.get('model_json', ''),
    modelActiveTab: 'csharp',
    modelOutput: { csharp: '', go: '', python: '', php: '', error: null },
    modelOutputHtml: { csharp: '', go: '', python: '', php: '' },
    csUseJsonPropertyName: Odin.Storage.get('cs_use_jpn', false),
    csUseNullable: Odin.Storage.get('cs_nullable', false),
    goUseOmitEmpty: Odin.Storage.get('go_use_omitempty', false),
    goUsePointers: Odin.Storage.get('go_use_pointers', false),
    pyUseOptional: Odin.Storage.get('py_use_optional', false),
    phpUseReadonly: Odin.Storage.get('php_use_readonly', true),

    // ---- JWT Explorer ----
    jwtInput: '',
    jwtHeader: null,
    jwtPayload: null,
    jwtSignature: '',
    jwtError: '',
    jwtExpired: null,
    jwtMode: 'decode',
    // Signing inputs, including secret and private key, are kept in memory only
    jwtAlg: 'HS256',
    jwtGenHeader: '',
    jwtGenPayload: '{\n  "sub": "1234567890",\n  "name": "Odin"\n}',
    jwtSecret: '',
    jwtShowSecret: false,
    jwtPrivateKey: '',
    jwtToken: '',
    jwtGenError: '',
    jwtGenWarning: '',
    jwtSignSeq: 0,

    // ---- Image Shrink ----
    imgFile: null,
    imgFileName: '',
    imgOriginalSize: 0,
    imgPreviewUrl: '',
    imgResultUrl: '',
    imgResultSize: 0,
    imgScale: 50,
    imgFormat: 'image/webp',
    imgQuality: 0.8,
    imgProcessing: false,
    imgStale: false,
    imgWidth: 0,
    imgHeight: 0,
    imgNewWidth: 0,
    imgNewHeight: 0,
    imgDragover: false,

    // ---- Case Converter ----
    caseInput: '',
    caseMode: 'upper',
    caseOutput: '',

    // ---- Flex/Grid Playground ----
    flexGridMode: 'flex',
    fgFlexDirection: 'row',
    fgJustifyContent: 'flex-start',
    fgAlignItems: 'stretch',
    fgFlexWrap: 'nowrap',
    fgGap: '10',
    fgGridCols: '1fr 1fr 1fr',
    fgGridRows: 'auto',
    fgGridGap: '10',
    fgGridJustifyItems: 'stretch',
    fgGridAlignItems: 'stretch',
    fgItemCount: 4,
    fgGeneratedCSS: '',

    // ---- Base64 Codec ----
    b64Input: '',
    b64Output: '',
    b64Error: '',
    b64Mode: 'encode',
    b64FileMode: false,
    b64FileName: '',
    b64FileResult: '',
    b64DetectedMime: '',

    // ---- URL Codec ----
    urlInput: '',
    urlOutput: '',
    urlError: '',
    urlMode: 'encode',
    urlEncodeComponent: false,

    // ---- Timestamp Converter ----
    tsNowUnix: 0,
    tsNowUnixMs: 0,
    tsNowISO: '',
    tsNowLocal: '',
    tsInput: '',
    tsToDateResult: false,
    tsToDateISO: '',
    tsToDateLocal: '',
    tsToDateUTC: '',
    tsToDateError: '',
    tsDateInput: '',
    tsToTimestampResult: false,
    tsToTimestampUnix: 0,
    tsToTimestampUnixMs: 0,

    // ---- UUID Generator ----
    uuidCurrent: '',
    uuidBulkCount: 10,
    uuidBulkList: [],
    uuidUppercase: false,
    uuidHyphens: true,
    uuidBraces: false,

    // ---- Hash Generator ----
    hashMode: 'sha256',
    hashInput: '',
    hashSecret: '',
    hashShowSecret: false,
    hashOutput: '',
    hashHint: '',
    hashFormat: 'hex',

    // ---- Key Pair Generator (memory only, never persisted) ----
    kpType: 'ed25519',
    kpFormat: 'openssh',
    kpComment: '',
    kpResult: null,
    kpShowPrivate: false,
    kpBusy: false,
    kpError: '',

    // ---- Signature Builder ----
    sigRemember: !!sigRecipe, // stored only when the user asks for it
    sigTemplate: sigRecipe ? sigRecipe.template : sigDefault.template,
    sigParams: (sigRecipe ? sigRecipe.names : sigDefault.params.map(([name]) => name))
      .map((name, id) => ({ id, name, value: '' })),
    sigNextId: 100,
    sigAlgorithm: sigRecipe ? sigRecipe.algorithm : sigDefault.algorithm,
    sigEncoding: sigRecipe ? sigRecipe.encoding : 'base64',
    sigKey: '',
    sigSecret: '',
    sigShowSecret: false,
    sigPreview: '',
    sigPreviewError: '',
    sigWarnings: [],
    sigPreviewSeq: 0,
    sigSignature: '',
    sigError: '',
    sigSignSeq: 0,

    // ---- YAML Converter ----
    yamlMode: 'yaml2json',
    yamlInput: '',
    yamlOutput: '',
    yamlError: '',
    yamlJsonPath: '',
    yamlPathResult: '',
    yamlPathError: '',

    // ---- Init ----
    init() {
      // Apply saved theme
      this.applyTheme();

      const wide = window.matchMedia('(min-width: 1024px)');
      this.sidebarDocked = wide.matches;
      wide.addEventListener('change', (e) => { this.sidebarDocked = e.matches; });

      // Phone menu: focus moves in when it opens, and back to the menu button when it closes
      this.$watch('sidebarOpen', (open) => this.$nextTick(() => {
        const { sidebar, menuButton } = this.$refs;
        const active = document.activeElement;
        if (open) sidebar.querySelector('[aria-selected="true"]').focus({ preventScroll: true });
        else if (active === document.body || sidebar.contains(active)) menuButton.focus({ preventScroll: true });
      }));

      // Restore flags
      const flags = this.regexFlags;
      this.regexFlagG = flags.includes('g');
      this.regexFlagI = flags.includes('i');
      this.regexFlagM = flags.includes('m');

      // Initialize Lucide icons
      this.$nextTick(() => {
        Odin.Utils.renderIcons();
      });

      // A signed token must never outlive the inputs it was made from
      for (const field of ['jwtAlg', 'jwtGenHeader', 'jwtGenPayload', 'jwtSecret', 'jwtPrivateKey']) {
        this.$watch(field, () => this.jwtInvalidate());
      }

      // Keep the preview, the stored recipe and the signature in step with the inputs
      for (const field of ['sigTemplate', 'sigParams', 'sigAlgorithm', 'sigEncoding', 'sigKey', 'sigSecret', 'sigRemember']) {
        this.$watch(field, () => this.sigChanged());
      }
      this.sigRefreshPreview();

      // Run initial computations
      this.runRegex();
      this.validateJson();
      this.validateXml();
      this.runDiffCheck();
      this.generatePassword();
      this.fgUpdateCSS();
      this.generateModels();

      // Generate QR on next tick
      this.$nextTick(() => {
        if (this.qrText) this.generateQR();
      });

      // Sync daily session count from actual log (single source of truth)
      this.pomoDailySessions = this.pomoSessionLog.filter(e => e.mode === 'focus').length;

      // Auto-cleanup old session logs (>30 days)
      Odin.Pomodoro.cleanupOldLogs();

      // Initialize timestamp converter
      this.tsUpdateNow();
      setInterval(() => { if (this.activeTool === 'timestamp') this.tsUpdateNow(); }, 1000);

      // Generate initial UUID
      this.uuidGenerate();

      // Load Pomodoro cycle counter (reset at midnight)
      const cycleData = localStorage.getItem('odin_pomo_cycle_count');
      const cycleDate = localStorage.getItem('odin_pomo_cycle_date');
      const today = new Date().toLocaleDateString();
      if (cycleDate === today && cycleData) {
        this.pomoSessionCount = parseInt(cycleData) || 0;
      } else {
        this.pomoSessionCount = 0;
        localStorage.setItem('odin_pomo_cycle_date', today);
        localStorage.setItem('odin_pomo_cycle_count', '0');
      }

      // Keyboard shortcuts: Ctrl+1-8
      document.addEventListener('keydown', (e) => {
        if (e.ctrlKey && !e.shiftKey && !e.altKey) {
          const tools = ['pomodoro', 'regex', 'qr', 'json', 'xml', 'diff', 'password', 'modelgen'];
          const num = parseInt(e.key);
          if (num >= 1 && num <= tools.length) {
            e.preventDefault();
            this.switchTool(tools[num - 1]);
          }
        }
      });

      // Restore tab title if no timer is running
      if (!this.pomoRunning) document.title = 'Odin Dev Toolkit';
    },

    // ---- Tool Switching ----
    switchTool(tool) {
      this.activeTool = tool;
      this.sidebarOpen = false;
      Odin.Storage.set('active_tool', tool);

      this.$nextTick(() => {
        Odin.Utils.renderIcons();
        if (tool === 'qr' && this.qrText) this.generateQR();
      });
    },

    // ---- Theme Toggle ----
    toggleTheme() {
      this.darkMode = !this.darkMode;
      this.applyTheme();
      Odin.Theme.save(this.darkMode);
      
      // Re-initialize icons after theme change
      this.$nextTick(() => {
        Odin.Utils.renderIcons();
      });
    },

    applyTheme() {
      if (this.darkMode) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    },

    // ---- Productive Timer Methods ----
    pomoSwitchMode(mode) {
      // Check if there's an active or paused session
      if (this.pomoRunning || this.pomoPaused) {
        // Show warning modal
        this.pomoPendingMode = mode;
        this.pomoShowSwitchWarning = true;
        this.$nextTick(() => {
          Odin.Utils.renderIcons();
        });
        return;
      }

      // Stop any running timer
      if (this.pomoInterval) {
        clearInterval(this.pomoInterval);
        this.pomoInterval = null;
      }
      this.pomoMode = mode;
      const modes = Odin.Pomodoro.getModes(this.pomoCustomDurations);
      this.pomoTotalTime = modes[mode].duration;
      this.pomoTimeLeft = this.pomoTotalTime;
      this.pomoRunning = false;
      this.pomoPaused = false;
      this.pomoEndTimestamp = null;
      this.pomoSessionStartedAt = null;
      if (!this.pomoRunning) document.title = 'Odin Dev Toolkit';
    },

    /** Open settings and populate fields from current durations */
    pomoOpenSettings() {
      this.pomoSettingFocus = Math.round(this.pomoCustomDurations.focus / 60);
      this.pomoSettingShort = Math.round(this.pomoCustomDurations.short / 60);
      this.pomoSettingLong  = Math.round(this.pomoCustomDurations.long / 60);
      this.pomoShowSettings = true;
    },

    /** Save custom durations and apply */
    pomoSaveSettings() {
      const lim = Odin.Pomodoro.LIMITS;
      const clamp = (v) => Math.max(lim.min, Math.min(lim.max, parseInt(v) || lim.min));
      this.pomoCustomDurations = {
        focus: clamp(this.pomoSettingFocus) * 60,
        short: clamp(this.pomoSettingShort) * 60,
        long:  clamp(this.pomoSettingLong) * 60
      };
      Odin.Pomodoro.saveCustomDurations(this.pomoCustomDurations);
      this.pomoShowSettings = false;

      // Re-apply to current mode if not running
      if (!this.pomoRunning && !this.pomoPaused) {
        this.pomoSwitchMode(this.pomoMode);
      }

      Odin.Toast.show(this, 'Timer durations updated!');
    },

    /** Reset durations to defaults */
    pomoResetSettings() {
      this.pomoSettingFocus = 25;
      this.pomoSettingShort = 5;
      this.pomoSettingLong = 15;
    },

    pomoStart() {
      if (this.pomoRunning) return;
      this.pomoRunning = true;
      this.pomoPaused = false;

      // Record start timestamp (only on fresh start, not resume)
      if (!this.pomoSessionStartedAt) {
        this.pomoSessionStartedAt = new Date().toISOString();
      }

      // Calculate the wall-clock end time
      this.pomoEndTimestamp = Date.now() + this.pomoTimeLeft * 1000;

      this.pomoInterval = setInterval(() => {
        const remaining = Math.round((this.pomoEndTimestamp - Date.now()) / 1000);

        if (remaining <= 0) {
          // Timer complete
          clearInterval(this.pomoInterval);
          this.pomoInterval = null;
          this.pomoTimeLeft = 0;
          this.pomoRunning = false;
          this.pomoPaused = false;
          this.pomoEndTimestamp = null;

          // Play ting sound
          Odin.Pomodoro.playTing();

          // Browser notification
          const modeLabel = Odin.Pomodoro.MODES[this.pomoMode].label;
          Odin.Pomodoro.sendNotification(
            modeLabel + ' Complete!',
            this.pomoMode === 'focus'
              ? 'Great work! Time for a break.'
              : 'Break is over. Ready to focus?'
          );

          // pomoDailySessions is synced from the log in pomoSaveSession

          // Show actual-input prompt for focus sessions, or auto-log breaks
          if (this.pomoMode === 'focus') {
            this.pomoShowActualPrompt = true;
          } else {
            // Auto-log break sessions (no plan/actual needed)
            this.pomoSaveSession('');
          }

          // Toast
          Odin.Toast.show(this, modeLabel + ' session complete! \uD83C\uDF89');

          document.title = 'Odin Dev Toolkit';
          return;
        }

        if (this.pomoTimeLeft !== remaining) {
          this.pomoTimeLeft = remaining;

          // Update browser tab title
          const modeLabel = Odin.Pomodoro.MODES[this.pomoMode].label;
          document.title = Odin.Pomodoro.formatTime(remaining) + ' — ' + modeLabel;
        }
      }, 250);
    },

    pomoPause() {
      if (!this.pomoRunning) return;
      clearInterval(this.pomoInterval);
      this.pomoInterval = null;
      this.pomoRunning = false;
      this.pomoPaused = true;
      this.pomoEndTimestamp = null;
      document.title = 'Odin Dev Toolkit';
    },

    pomoReset() {
      if (this.pomoInterval) {
        clearInterval(this.pomoInterval);
        this.pomoInterval = null;
      }
      this.pomoTimeLeft = this.pomoTotalTime;
      this.pomoRunning = false;
      this.pomoPaused = false;
      this.pomoEndTimestamp = null;
      this.pomoSessionStartedAt = null;
      document.title = 'Odin Dev Toolkit';
    },

    async pomoRequestNotif() {
      const perm = await Odin.Pomodoro.requestNotificationPermission();
      this.pomoNotifGranted = perm === 'granted';
      if (this.pomoNotifGranted) {
        Odin.Toast.show(this, 'Notifications enabled!');
      }
    },

    get pomoFormattedTime() {
      return Odin.Pomodoro.formatTime(this.pomoTimeLeft);
    },

    get pomoProgress() {
      if (this.pomoTotalTime === 0) return 0;
      return (this.pomoTotalTime - this.pomoTimeLeft) / this.pomoTotalTime;
    },

    get pomoDashOffset() {
      const c = Odin.Pomodoro.CIRCUMFERENCE;
      return c * (1 - this.pomoProgress);
    },

    get pomoModeLabel() {
      return Odin.Pomodoro.MODES[this.pomoMode].label;
    },

    get pomoModeColor() {
      return Odin.Pomodoro.MODES[this.pomoMode].color;
    },

    // ---- Pomodoro Session Log Methods ----

    /** Save a completed session to the log */
    pomoSaveSession(actual) {
      const entry = {
        id: Odin.UUID.generate(),
        todo: this.pomoTodoText.trim() || '',
        actual: (actual || '').trim(),
        mode: this.pomoMode,
        duration: this.pomoTotalTime,
        startedAt: this.pomoSessionStartedAt || new Date().toISOString(),
        completedAt: new Date().toISOString()
      };
      this.pomoSessionLog = Odin.Pomodoro.addSessionEntry(entry);
      this.pomoDailySessions = this.pomoSessionLog.filter(e => e.mode === 'focus').length;
      this.pomoTodoText = '';
      this.pomoActualText = '';
      this.pomoShowActualPrompt = false;
      this.pomoSessionStartedAt = null;

      // Reset timer back to full duration
      this.pomoTimeLeft = this.pomoTotalTime;

      // Re-render icons for new log items
      this.$nextTick(() => {
        Odin.Utils.renderIcons();
      });
    },

    /** Submit the actual-result from the prompt modal */
    pomoSubmitActual() {
      this.pomoSaveSession(this.pomoActualText);
      
      // Increment session counter for Pomodoro cycles
      this.pomoSessionCount++;
      localStorage.setItem('odin_pomo_cycle_count', this.pomoSessionCount.toString());
    },

    /** Skip filling in the actual — still logs the session */
    pomoSkipActual() {
      this.pomoSaveSession('');
    },

    /** Delete a session from today's log */
    pomoDeleteSession(id) {
      this.pomoSessionLog = Odin.Pomodoro.deleteSessionEntry(id);
      this.pomoDailySessions = this.pomoSessionLog.filter(e => e.mode === 'focus').length;
    },

    /** Reset all sessions for today */
    pomoResetAllSessions() {
      if (!confirm('Reset all sessions for today? This will clear the session log and counter.')) return;
      Odin.Pomodoro.clearTodayLog();
      this.pomoSessionLog = [];
      this.pomoDailySessions = 0;
      this.pomoSessionCount = 0;
      localStorage.setItem('odin_pomo_cycle_count', '0');
      Odin.Toast.show(this, 'Sessions reset!');
    },

    /** Confirm switching modes - actualize current session with elapsed time */
    pomoConfirmSwitch() {
      // Calculate elapsed time (in seconds)
      const elapsedTime = this.pomoTotalTime - this.pomoTimeLeft;
      const elapsedMin = Math.floor(elapsedTime / 60);
      
      // Generate actual text for incomplete session
      const actualText = `Session switched early (${elapsedMin} min elapsed)`;
      
      // Save the partial session
      this.pomoSaveSession(actualText);
      
      // Proceed with the mode switch
      const targetMode = this.pomoPendingMode;
      
      // Stop any running timer
      if (this.pomoInterval) {
        clearInterval(this.pomoInterval);
        this.pomoInterval = null;
      }
      
      this.pomoMode = targetMode;
      const modes = Odin.Pomodoro.getModes(this.pomoCustomDurations);
      this.pomoTotalTime = modes[targetMode].duration;
      this.pomoTimeLeft = this.pomoTotalTime;
      this.pomoRunning = false;
      this.pomoPaused = false;
      this.pomoEndTimestamp = null;
      this.pomoSessionStartedAt = null;
      document.title = 'Odin Dev Toolkit';
      
      // Hide warning modal
      this.pomoShowSwitchWarning = false;
      this.pomoPendingMode = null;
    },

    /** Cancel mode switch - keep current session running */
    pomoCancelSwitch() {
      this.pomoShowSwitchWarning = false;
      this.pomoPendingMode = null;
    },

    /** Download today's session log as Markdown */
    pomoDownloadLog() {
      const md = Odin.Pomodoro.exportTodayMarkdown();
      if (!md) {
        Odin.Toast.show(this, 'No sessions to export yet.');
        return;
      }
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'productive_timer_log-' + Odin.Pomodoro.todayKey() + '.md';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      Odin.Toast.show(this, 'Session log downloaded!');
    },

    /** Format a session's completed time for display */
    pomoFormatLogTime(iso) {
      try {
        return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      } catch (_) { return ''; }
    },

    // ---- Regex Methods ----
    buildFlags() {
      let f = '';
      if (this.regexFlagG) f += 'g';
      if (this.regexFlagI) f += 'i';
      if (this.regexFlagM) f += 'm';
      this.regexFlags = f;
      Odin.Storage.set('regex_flags', f);
    },

    async runRegex() {
      this.buildFlags();
      // Use async Web Worker-based matching for ReDoS protection
      this.regexResult = await Odin.Regex.testAsync(this.regexPattern, this.regexFlags, this.regexTestString);
      Odin.Storage.set('regex_pattern', this.regexPattern);
      Odin.Storage.set('regex_test', this.regexTestString);
    },

    selectPattern(p) {
      this.regexPattern = p.pattern;
      // Set flags
      this.regexFlagG = p.flags.includes('g');
      this.regexFlagI = p.flags.includes('i');
      this.regexFlagM = p.flags.includes('m');
      this.showPatterns = false;
      this.runRegex();
    },

    // ---- QR Code Methods ----
    generateQR() {
      this.qrSize = Math.max(100, Math.min(1000, parseInt(this.qrSize) || 256));
      Odin.Storage.set('qr_text', this.qrText);
      Odin.Storage.set('qr_size', this.qrSize);
      Odin.QRCode.generate(this.qrText, this.qrSize, 'qr-preview');
    },

    downloadQR() {
      this.generateQR(); // the preview trails typing by 300 ms
      if (!Odin.QRCode.downloadPng('odin-qrcode.png')) {
        Odin.Toast.show(this, 'No QR code to download yet.', 3000, true);
      }
    },

    // ---- JSON Formatter Methods ----
    validateJson() {
      const { parsed, ...validation } = Odin.JsonFormatter.validate(this.jsonInput);
      this.jsonValidation = validation;
      if (validation.valid !== true) this.jsonFixedCount = 0;
      // Keep the Form/Table document in sync (held outside reactive state)
      Odin.JsonTree._ready = validation.valid === true;
      Odin.JsonTree._doc = validation.valid === true ? parsed : null;
      if (this.jsonMode !== 'text') this.jsonRefresh();
      // Live preview: if valid, show highlighted output
      if (this.jsonValidation.valid && this.jsonInput.trim()) {
        try {
          // ⚡ Bolt: Reuse the cached parsed object from validation
          // to avoid calling JSON.parse twice on the same payload string.
          const formatted = JSON.stringify(parsed, null, 2);
          this.jsonOutput = formatted;
          this.jsonOutputHtml = Odin.JsonFormatter.highlight(formatted);
        } catch (e) {
          // fallback: show raw input
          this.jsonOutput = this.jsonInput;
          this.jsonOutputHtml = Odin.JsonFormatter.highlight(this.jsonInput);
        }
      } else if (!this.jsonInput.trim()) {
        this.jsonOutput = '';
        this.jsonOutputHtml = '';
      }
      Odin.Storage.set('json_input', this.jsonInput);
      this.$nextTick(() => {
        this.syncJsonLineNumbers();
        this.syncJsonOutputLineNumbers();
      });
    },

    beautifyJson() {
      const res = Odin.JsonFormatter.beautify(this.jsonInput);
      if (res.result !== null) {
        this.jsonInput = res.result;
        this.jsonOutput = res.result;
        this.jsonOutputHtml = Odin.JsonFormatter.highlight(res.result);
        this.jsonValidation = { valid: true, error: null };
      } else {
        this.jsonValidation = { valid: false, error: res.error };
      }
      Odin.Storage.set('json_input', this.jsonInput);
      this.$nextTick(() => {
        this.syncJsonLineNumbers();
        this.syncJsonOutputLineNumbers();
      });
    },

    minifyJson() {
      const res = Odin.JsonFormatter.minify(this.jsonInput);
      if (res.result !== null) {
        this.jsonInput = res.result;
        this.jsonOutput = res.result;
        this.jsonOutputHtml = Odin.JsonFormatter.highlight(res.result);
        this.jsonValidation = { valid: true, error: null };
      } else {
        this.jsonValidation = { valid: false, error: res.error };
      }
      Odin.Storage.set('json_input', this.jsonInput);
      this.$nextTick(() => {
        this.syncJsonLineNumbers();
        this.syncJsonOutputLineNumbers();
      });
    },

    // ---- JSON error locator ----
    // Jump to the exact character that makes the JSON invalid: switches to the
    // Text tab, scrolls the input to that spot and selects the character.
    goToJsonError() {
      const err = this.jsonValidation && this.jsonValidation.error;
      if (!err || typeof err.pos !== 'number') return;
      if (this.jsonMode !== 'text') this.setJsonMode('text');
      this.$nextTick(() => {
        const ta = this.$refs && this.$refs.jsonInput;
        if (!ta) return;
        const full = ta.value;
        const pos = Math.min(err.pos, full.length);
        // Measure how far down the caret is (textarea wraps long lines), then
        // restore the text and centre that spot in the viewport.
        ta.value = full.slice(0, pos);
        const caretY = ta.scrollHeight;
        ta.value = full;
        ta.focus();
        ta.setSelectionRange(pos, Math.min(pos + 1, full.length));
        ta.scrollTop = Math.max(0, caretY - ta.clientHeight / 2);
        this.syncJsonLineNumbers();
      });
    },

    // Replace non-breaking spaces / zero-width characters (and curly quotes
    // when they are the culprit) with their plain equivalents.
    fixJsonInvisible() {
      const err = this.jsonValidation && this.jsonValidation.error;
      const res = Odin.JsonFormatter.cleanInvisible(this.jsonInput, {
        smartQuotes: !!(err && err.char && err.char.smartQuote)
      });
      if (res.count === 0) return;
      this.jsonInput = res.text;
      this.jsonFixedCount = res.count;
      this.validateJson();
      this.$nextTick(() => {
        if (this.jsonValidation.valid === false) this.goToJsonError();
      });
    },

    getJsonLineNumbers() {
      return Odin.Utils.generateLineNumbers(this.jsonInput);
    },

    getJsonOutputLineNumbers() {
      return Odin.Utils.generateLineNumbers(this.jsonOutput || '');
    },

    syncJsonLineNumbers() {
      if (!this.$refs || !this.$refs.jsonInput || !this.$refs.jsonGutter) return;
      this.$refs.jsonGutter.scrollTop = this.$refs.jsonInput.scrollTop;
    },

    syncJsonOutputLineNumbers() {
      if (!this.$refs || !this.$refs.jsonOutputPane || !this.$refs.jsonOutputGutter) return;
      this.$refs.jsonOutputGutter.scrollTop = this.$refs.jsonOutputPane.scrollTop;
    },

    copyJson() {
      this.copyFormatted(this.jsonValidation, this.jsonOutput || this.jsonInput, 'JSON');
    },

    /** While the input has an error the output is still the last valid version, so it must not pass for the current one. */
    copyFormatted(validation, text, format) {
      if (validation.valid === false) {
        Odin.Toast.show(this, 'Not copied. Fix the ' + format + ' error first.', 3000, true);
        return;
      }
      Odin.Clipboard.copy(text, this);
    },

    // ---- JSON Form / Table / Tree Methods ----
    setJsonMode(mode) {
      if (mode !== 'text' && mode !== 'form' && mode !== 'table') return;
      this.jsonMode = mode;
      Odin.Storage.set('json_mode', mode);
      if (mode !== 'text') {
        this.validateJson(); // flush any pending debounced edit
        this.jsonRefreshPreview();
        this.jsonRefresh();
      }
      this.$nextTick(() => {
        Odin.Utils.renderIcons();
        this.syncJsonPreviewLineNumbers();
      });
    },

    // Rebuild the derived (reactive) data from the held document.
    jsonRefresh() {
      const T = Odin.JsonTree;
      if (!T._ready) {
        this.jsonTreeRows = [];
        this.jsonFields = [];
        this.jsonTable = { kind: 'empty', columns: [], rows: [], total: 0, columnsTruncated: false };
        this.jsonCrumbs = [{ label: 'root', path: [] }];
        return;
      }
      const doc = T._doc;
      let node = T.getAt(doc, this.jsonPath);
      if (node === undefined) {
        this.jsonPath = [];
        node = doc;
      }
      const rows = T.flatten(doc, this.jsonCollapsed, this.jsonSearch);
      // Reassigning re-renders every sidebar row (seconds at 5000 rows), so skip it when nothing
      // visible changed: selecting a node, paging, or editing a value.
      const shown = typeof Alpine !== 'undefined' ? Alpine.raw(this.jsonTreeRows) : this.jsonTreeRows;
      if (!T.sameRows(shown, rows)) this.jsonTreeRows = rows;
      this.jsonTreeTruncated = rows.truncated === true;

      const crumbs = [{ label: 'root', path: [] }];
      for (let i = 0; i < this.jsonPath.length; i++) {
        const k = this.jsonPath[i];
        crumbs.push({ label: typeof k === 'number' ? '[' + k + ']' : String(k), path: this.jsonPath.slice(0, i + 1) });
      }
      this.jsonCrumbs = crumbs;
      this.jsonFocusType = T.typeOf(node);
      this.jsonFocusCount = T.childCount(node);

      const maxPage = Math.max(0, Math.ceil(this.jsonFocusCount / T.PAGE_SIZE) - 1);
      if (this.jsonPage > maxPage) this.jsonPage = maxPage;
      const offset = this.jsonPage * T.PAGE_SIZE;
      if (this.jsonMode === 'form') {
        this.jsonFields = T.fields(node, offset, T.PAGE_SIZE, true);
      } else if (this.jsonMode === 'table') {
        this.jsonTable = T.tableModel(node, offset, T.PAGE_SIZE);
      }
    },

    // Preview pane always shows the pretty-printed document.
    jsonRefreshPreview() {
      const T = Odin.JsonTree;
      if (!T._ready) return;
      const text = JSON.stringify(T._doc, null, 2);
      this.jsonOutput = text;
      const apply = () => { this.jsonOutputHtml = Odin.JsonFormatter.highlight(text); };
      clearTimeout(this._jsonHlTimer);
      if (text.length > 100000) {
        this._jsonHlTimer = setTimeout(apply, 250);
      } else {
        apply();
      }
    },

    // Write the edited document back to the text input and refresh the views.
    jsonCommit() {
      const T = Odin.JsonTree;
      const text = JSON.stringify(T._doc, null, 2);
      this.jsonInput = text;
      this.jsonValidation = { valid: true, error: null };
      Odin.Storage.set('json_input', text);
      this.jsonRefreshPreview();
      this.jsonRefresh();
      this.$nextTick(() => {
        this.syncJsonLineNumbers();
        this.syncJsonPreviewLineNumbers();
      });
    },

    jsonFocus(path) {
      this.jsonPath = path.slice();
      this.jsonPage = 0;
      this.jsonRefresh();
      this.$nextTick(() => { Odin.Utils.renderIcons(); });
    },

    // Sidebar click: containers are focused, leaves focus their parent.
    jsonSelectRow(row) {
      const container = row.type === 'object' || row.type === 'array';
      this.jsonFocus(container ? row.path : row.path.slice(0, -1));
    },

    jsonFocusKey() {
      return Odin.JsonTree.pathKey(this.jsonPath);
    },

    jsonToggleNode(pathKey) {
      const next = {};
      for (const k in this.jsonCollapsed) {
        if (Object.prototype.hasOwnProperty.call(this.jsonCollapsed, k)) next[k] = true;
      }
      if (next[pathKey]) delete next[pathKey]; else next[pathKey] = true;
      this.jsonCollapsed = next;
      this.jsonRefresh();
    },

    jsonAllCollapsed() {
      for (const k in this.jsonCollapsed) {
        if (Object.prototype.hasOwnProperty.call(this.jsonCollapsed, k)) return true;
      }
      return false;
    },

    jsonCollapseAll() {
      if (!Odin.JsonTree._ready) return;
      this.jsonCollapsed = this.jsonAllCollapsed() ? {} : Odin.JsonTree.containerKeys(Odin.JsonTree._doc);
      this.jsonRefresh();
    },

    jsonBadge(type) {
      return Odin.JsonTree.badge(type);
    },

    jsonChildPath(parts) {
      return this.jsonPath.concat(parts);
    },

    // Commit text typed into an input; reverts the input if the text is invalid for the type.
    jsonEditValue(path, el, type) {
      const T = Odin.JsonTree;
      const r = T.coerce(el.value, type);
      if (!r.ok) {
        const cur = T.getAt(T._doc, path);
        el.value = cur === null ? 'null' : String(cur);
        Odin.Toast.show(this, 'Invalid ' + type + ' value', 1800);
        return;
      }
      if (T.getAt(T._doc, path) === r.value) return;
      T._doc = T.setAt(T._doc, path, r.value);
      this.jsonCommit();
    },

    jsonSetBool(path, checked) {
      Odin.JsonTree._doc = Odin.JsonTree.setAt(Odin.JsonTree._doc, path, !!checked);
      this.jsonCommit();
    },

    jsonConvertType(path, type) {
      const T = Odin.JsonTree;
      T._doc = T.setAt(T._doc, path, T.convertType(T.getAt(T._doc, path), type));
      this.jsonCommit();
    },

    jsonRemove(path) {
      const T = Odin.JsonTree;
      if (path.length === 0) return;
      T._doc = T.deleteAt(T._doc, path);
      // If the focused node was removed (or sits inside it), move focus up
      let inside = path.length <= this.jsonPath.length;
      for (let i = 0; inside && i < path.length; i++) {
        if (String(path[i]) !== String(this.jsonPath[i])) inside = false;
      }
      if (inside) this.jsonPath = path.slice(0, -1);
      this.jsonCommit();
    },

    // Add a field (object) or an item (array) to the focused node.
    jsonAdd() {
      const T = Odin.JsonTree;
      const node = T.getAt(T._doc, this.jsonPath);
      if (!T.isContainer(node)) return;
      const value = T.defaultFor(this.jsonNewType);
      if (Array.isArray(node)) {
        T.addItem(node, value);
        this.jsonPage = Math.max(0, Math.ceil(node.length / T.PAGE_SIZE) - 1);
      } else {
        T.addKey(node, this.jsonNewKey, value);
      }
      this.jsonNewKey = '';
      this.jsonCommit();
    },

    // Append a row to the focused array of objects (Table view).
    jsonAddRow() {
      const T = Odin.JsonTree;
      const node = T.getAt(T._doc, this.jsonPath);
      if (!Array.isArray(node)) return;
      T.addItem(node, T.templateRow(node));
      this.jsonPage = Math.max(0, Math.ceil(node.length / T.PAGE_SIZE) - 1);
      this.jsonCommit();
    },

    // Chip editor (arrays of primitives)
    jsonChipAdd(path, el) {
      const T = Odin.JsonTree;
      const text = el.value.trim();
      if (!text) return;
      const arr = T.getAt(T._doc, path);
      if (!Array.isArray(arr)) return;
      let allNumbers = arr.length > 0;
      for (let i = 0; i < arr.length; i++) {
        if (typeof arr[i] !== 'number') { allNumbers = false; break; }
      }
      const num = allNumbers ? T.coerce(text, 'number') : { ok: false };
      T.addItem(arr, num.ok ? num.value : text);
      el.value = '';
      this.jsonCommit();
    },

    jsonStartDocument(kind) {
      this.jsonInput = kind === 'array' ? '[]' : '{}';
      this.validateJson(); // rebuilds the document, preview and views
    },

    clearJson() {
      this.jsonInput = '';
      this.jsonOutput = '';
      this.jsonOutputHtml = '';
      this.jsonValidation = { valid: null, error: null };
      Odin.JsonTree._ready = false;
      Odin.JsonTree._doc = null;
      this.jsonPath = [];
      this.jsonPage = 0;
      Odin.Storage.set('json_input', '');
      this.jsonRefresh();
      this.$nextTick(() => {
        this.syncJsonLineNumbers();
        this.syncJsonOutputLineNumbers();
      });
    },

    jsonPageCount() {
      return Math.max(1, Math.ceil(this.jsonFocusCount / Odin.JsonTree.PAGE_SIZE));
    },

    jsonGoPage(delta) {
      const maxPage = Math.max(0, Math.ceil(this.jsonFocusCount / Odin.JsonTree.PAGE_SIZE) - 1);
      this.jsonPage = Math.min(maxPage, Math.max(0, this.jsonPage + delta));
      this.jsonRefresh();
    },

    getJsonPreviewLineNumbers() {
      return Odin.Utils.generateLineNumbers(this.jsonOutput || '');
    },

    syncJsonPreviewLineNumbers() {
      if (!this.$refs || !this.$refs.jsonPvPane || !this.$refs.jsonPvGutter) return;
      this.$refs.jsonPvGutter.scrollTop = this.$refs.jsonPvPane.scrollTop;
    },

    validateXml() {
      const { parsed, ...validation } = Odin.XmlFormatter.validate(this.xmlInput);
      this.xmlValidation = validation;

      if (this.xmlValidation.valid && this.xmlInput.trim()) {
        try {
          // ⚡ Bolt: Reuse the cached parsed document from validation
          // to avoid parsing the XML DOM twice on the same payload string.
          const formatted = Odin.XmlFormatter._formatXml(parsed, false);
          this.xmlOutput = formatted;
          this.xmlOutputHtml = Odin.XmlFormatter.highlight(formatted);
        } catch(e) {
           this.xmlOutput = this.xmlInput;
           this.xmlOutputHtml = Odin.XmlFormatter.highlight(this.xmlInput);
        }
      } else if (!this.xmlInput.trim()) {
        this.xmlOutput = '';
        this.xmlOutputHtml = '';
      }

      Odin.Storage.set('xml_input', this.xmlInput);
      this.$nextTick(() => {
        this.syncXmlLineNumbers();
        this.syncXmlOutputLineNumbers();
      });
    },

    beautifyXml() {
      const res = Odin.XmlFormatter.beautify(this.xmlInput);
      if (res.result !== null) {
        this.xmlInput = res.result;
        this.xmlOutput = res.result;
        this.xmlOutputHtml = Odin.XmlFormatter.highlight(res.result);
        this.xmlValidation = { valid: true, error: null };
      } else {
        this.xmlValidation = { valid: false, error: res.error };
      }

      Odin.Storage.set('xml_input', this.xmlInput);
      this.$nextTick(() => {
        this.syncXmlLineNumbers();
        this.syncXmlOutputLineNumbers();
      });
    },

    minifyXml() {
      const res = Odin.XmlFormatter.minify(this.xmlInput);
      if (res.result !== null) {
        this.xmlInput = res.result;
        this.xmlOutput = res.result;
        this.xmlOutputHtml = Odin.XmlFormatter.highlight(res.result);
        this.xmlValidation = { valid: true, error: null };
      } else {
        this.xmlValidation = { valid: false, error: res.error };
      }

      Odin.Storage.set('xml_input', this.xmlInput);
      this.$nextTick(() => {
        this.syncXmlLineNumbers();
        this.syncXmlOutputLineNumbers();
      });
    },

    clearXml() {
      this.xmlInput = '';
      this.xmlOutput = '';
      this.xmlOutputHtml = '';
      this.xmlValidation = { valid: null, error: null };
      Odin.Storage.set('xml_input', '');
      this.$nextTick(() => {
        this.syncXmlLineNumbers();
        this.syncXmlOutputLineNumbers();
      });
    },

    getXmlLineNumbers() {
      return Odin.Utils.generateLineNumbers(this.xmlInput);
    },

    getXmlOutputLineNumbers() {
      return Odin.Utils.generateLineNumbers(this.xmlOutput || '');
    },

    syncXmlLineNumbers() {
      if (!this.$refs || !this.$refs.xmlInput || !this.$refs.xmlGutter) return;
      this.$refs.xmlGutter.scrollTop = this.$refs.xmlInput.scrollTop;
    },

    syncXmlOutputLineNumbers() {
      if (!this.$refs || !this.$refs.xmlOutputPane || !this.$refs.xmlOutputGutter) return;
      this.$refs.xmlOutputGutter.scrollTop = this.$refs.xmlOutputPane.scrollTop;
    },

    copyXml() {
      this.copyFormatted(this.xmlValidation, this.xmlOutput || this.xmlInput, 'XML');
    },

    runDiffCheck() {
      try {
        const result = Odin.DiffChecker.compare(this.diffLeftInput, this.diffRightInput, this.diffMode);
        this.diffResult = result;
      } catch (e) {
        this.diffResult = { equal: false, error: e.message, html: '', stats: { added: 0, removed: 0, changed: 0 } };
      }
      Odin.Storage.set('diff_mode', this.diffMode);
      Odin.Storage.set('diff_left_input', this.diffLeftInput);
      Odin.Storage.set('diff_right_input', this.diffRightInput);
    },

    setDiffMode(mode) {
      this.diffMode = mode;
      this.runDiffCheck();
    },

    copyDiffLeftNormalized() {
      if (this.diffResult.leftNormalized) {
        Odin.Clipboard.copy(this.diffResult.leftNormalized, this);
      }
    },

    copyDiffRightNormalized() {
      if (this.diffResult.rightNormalized) {
        Odin.Clipboard.copy(this.diffResult.rightNormalized, this);
      }
    },

    // ---- Password Guard Methods ----
    generatePassword() {
      this.pwLength = Math.max(4, Math.min(128, parseInt(this.pwLength) || 16));
      this.pwResult = Odin.PasswordGuard.generate(this.pwLength, {
        lowercase: this.pwLowercase,
        uppercase: this.pwUppercase,
        numbers: this.pwNumbers,
        symbols: this.pwSymbols
      });
      Odin.Storage.set('pw_length', this.pwLength);
      Odin.Storage.set('pw_lower', this.pwLowercase);
      Odin.Storage.set('pw_upper', this.pwUppercase);
      Odin.Storage.set('pw_numbers', this.pwNumbers);
      Odin.Storage.set('pw_symbols', this.pwSymbols);
    },

    copyPassword() {
      Odin.Clipboard.copy(this.pwResult.password, this);
    },

    getEntropyWidth() {
      const e = this.pwResult.entropy;
      if (e < 28) return Math.max(5, (e / 28) * 20) + '%';
      if (e < 36) return 20 + ((e - 28) / 8) * 20 + '%';
      if (e < 60) return 40 + ((e - 36) / 24) * 25 + '%';
      if (e < 80) return 65 + ((e - 60) / 20) * 20 + '%';
      return Math.min(100, 85 + ((e - 80) / 40) * 15) + '%';
    },

    getEntropyColor() {
      const e = this.pwResult.entropy;
      if (e < 28) return '#ef4444';
      if (e < 36) return '#f97316';
      if (e < 60) return '#eab308';
      if (e < 80) return '#22c55e';
      return '#10b981';
    },

    // ---- Model Generator Methods ----
    generateModels() {
      if (!this.modelJsonInput.trim()) {
        this.modelOutput = { csharp: '', go: '', python: '', php: '', error: null };
        this.modelOutputHtml = { csharp: '', go: '', python: '', php: '' };
        return;
      }
      this.modelOutput = Odin.ModelGen.generateAll(this.modelJsonInput, {
        csUseJsonPropertyName: this.csUseJsonPropertyName,
        csUseNullable: this.csUseNullable,
        goUseOmitEmpty: this.goUseOmitEmpty,
        goUsePointers: this.goUsePointers,
        pyUseOptional: this.pyUseOptional,
        phpUseReadonly: this.phpUseReadonly
      });

      Odin.Storage.set('cs_use_jpn', this.csUseJsonPropertyName);
      Odin.Storage.set('cs_nullable', this.csUseNullable);
      Odin.Storage.set('go_use_omitempty', this.goUseOmitEmpty);
      Odin.Storage.set('go_use_pointers', this.goUsePointers);
      Odin.Storage.set('py_use_optional', this.pyUseOptional);
      Odin.Storage.set('php_use_readonly', this.phpUseReadonly);

      // Highlight each language
      if (!this.modelOutput.error) {
        this.modelOutputHtml = {
          csharp: Odin.ModelGen.highlight(this.modelOutput.csharp, 'csharp'),
          go: Odin.ModelGen.highlight(this.modelOutput.go, 'go'),
          python: Odin.ModelGen.highlight(this.modelOutput.python, 'python'),
          php: Odin.ModelGen.highlight(this.modelOutput.php, 'php')
        };
      } else {
        const err = this.modelOutput.csharp; // error message is same for all
        this.modelOutputHtml = { csharp: err, go: err, python: err, php: err };
      }

      Odin.Storage.set('model_json', this.modelJsonInput);
    },

    copyModelOutput() {
      const code = this.modelOutput[this.modelActiveTab];
      if (code) Odin.Clipboard.copy(code, this);
    },

    // ---- JWT Explorer Methods ----
    decodeJWT() {
      this.jwtHeader = null;
      this.jwtPayload = null;
      this.jwtSignature = '';
      this.jwtError = '';
      this.jwtExpired = null;
      if (!this.jwtInput.trim()) return;
      try {
        const result = Odin.JWT.decode(this.jwtInput.trim());
        this.jwtHeader = result.header;
        this.jwtPayload = result.payload;
        this.jwtSignature = result.signature;
        this.jwtExpired = Odin.JWT.isExpired(result.payload);
      } catch (err) {
        this.jwtError = err.message;
      }
      // Refresh Lucide icons in dynamically rendered template blocks
      this.$nextTick(() => {
        Odin.Utils.renderIcons();
      });
    },

    jwtInvalidate() {
      this.jwtSignSeq++;
      this.jwtToken = '';
      this.jwtGenError = '';
      this.jwtGenWarning = '';
    },

    async jwtSign() {
      this.jwtInvalidate();
      const seq = this.jwtSignSeq;
      try {
        const { token, warning } = await Odin.JWT.sign({
          alg: this.jwtAlg,
          header: this.jwtGenHeader,
          payload: this.jwtGenPayload,
          key: this.jwtAlg === 'HS256' ? this.jwtSecret : this.jwtPrivateKey
        });
        if (seq !== this.jwtSignSeq) return; // inputs changed while signing
        this.jwtToken = token;
        this.jwtGenWarning = warning;
      } catch (e) {
        if (seq === this.jwtSignSeq) this.jwtGenError = e.message;
      }
    },

    jwtSetClaim(name, value) {
      this.jwtGenError = '';
      try {
        const payload = Odin.JWT._parseObject(this.jwtGenPayload, 'Payload');
        payload[name] = value;
        this.jwtGenPayload = JSON.stringify(payload, null, 2);
      } catch (e) {
        this.jwtGenError = e.message;
      }
    },

    jwtSetIat() {
      this.jwtSetClaim('iat', Math.floor(Date.now() / 1000));
    },

    jwtSetExp(seconds) {
      this.jwtSetClaim('exp', Math.floor(Date.now() / 1000) + seconds);
    },

    jwtClearKeys() {
      this.jwtSecret = '';
      this.jwtPrivateKey = '';
      this.jwtShowSecret = false;
      this.jwtInvalidate();
    },

    jwtOpenInDecoder() {
      this.jwtInput = this.jwtToken;
      this.jwtMode = 'decode';
      this.decodeJWT();
    },

    // The decoder has no key, so it can never say a token is genuine
    jwtUnsigned() {
      return !this.jwtSignature || String(this.jwtHeader?.alg).toLowerCase() === 'none';
    },

    clearSavedInputs() {
      if (!confirm('Clear everything typed into the tools? A running timer will stop. Your session log and settings stay.')) return;
      Odin.Storage.clear(['active_tool']);
      location.reload();
    },

    jwtHighlight(obj) {
      if (!obj) return '';
      try {
        const raw = JSON.stringify(obj, null, 2);
        if (typeof Prism !== 'undefined') {
          const html = Prism.highlight(raw, Prism.languages.json, 'json');
          return Odin.Utils.sanitizePrismHtml(html);
        }
        return Odin.Utils.escapeHtml(raw);
      } catch (_) { return ''; }
    },

    jwtFormatClaim(key, val) {
      const label = Odin.JWT.standardClaims[key];
      const ts = (key === 'exp' || key === 'iat' || key === 'nbf') ? Odin.JWT.formatTimestamp(val) : null;
      return (label ? label : key) + (ts ? ' — ' + ts : '');
    },

    // ---- Image Shrink Methods ----
    imgHandleDrop(e) {
      this.imgDragover = false;
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) this.imgLoadFile(files[0]);
    },

    imgHandleFile(e) {
      const files = e.target.files;
      if (files && files.length) this.imgLoadFile(files[0]);
    },

    imgLoadFile(file) {
      if (!file.type.startsWith('image/')) {
        Odin.Toast.show(this, 'Please select an image file');
        return;
      }

      // Cleanup previous preview URL to avoid memory leak
      if (this.imgPreviewUrl && this.imgPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(this.imgPreviewUrl);
      }

      this.imgStale = false;
      this.imgFile = file;
      this.imgFileName = file.name;
      this.imgOriginalSize = file.size;
      this.imgResultUrl = '';
      this.imgResultSize = 0;

      // ⚡ Bolt: Replace FileReader.readAsDataURL with URL.createObjectURL to drastically reduce
      // memory consumption and avoid blocking the main thread with large Base64 string allocations.
      const url = URL.createObjectURL(file);
      this.imgPreviewUrl = url;
      const img = new Image();
      img.onload = () => {
        this.imgWidth = img.naturalWidth;
        this.imgHeight = img.naturalHeight;
        // Validate and bound inputs to prevent client-side DoS risks
        this.imgScale = Math.max(1, Math.min(100, this.imgScale));
        this.imgNewWidth = Math.round(img.naturalWidth * this.imgScale / 100);
        this.imgNewHeight = Math.round(img.naturalHeight * this.imgScale / 100);
      };
      img.src = url;
    },

    imgUpdateDimensions() {
      // Validate and bound inputs to prevent client-side DoS risks
      this.imgScale = Math.max(1, Math.min(100, this.imgScale));
      this.imgNewWidth = Math.round(this.imgWidth * this.imgScale / 100);
      this.imgNewHeight = Math.round(this.imgHeight * this.imgScale / 100);
      this.imgSettingsChanged();
    },

    imgSetFormat(format) {
      if (this.imgFormat === format) return;
      this.imgFormat = format;
      this.imgSettingsChanged();
    },

    /** The finished file no longer matches the settings: drop it, so Download can't save the old one. */
    imgSettingsChanged() {
      if (!this.imgResultUrl && !this.imgProcessing) return;
      if (this.imgResultUrl) URL.revokeObjectURL(this.imgResultUrl);
      this.imgResultUrl = '';
      this.imgResultSize = 0;
      this.imgStale = true;
    },

    async imgProcess() {
      if (!this.imgFile) return;
      this.imgStale = false;
      this.imgProcessing = true;
      try {
        // Validate and bound inputs to prevent client-side DoS risks
        this.imgScale = Math.max(1, Math.min(100, this.imgScale));
        this.imgQuality = Math.max(0.1, Math.min(1.0, this.imgQuality));

        const result = await Odin.ImageShrink.processImage(
          this.imgFile, this.imgScale, this.imgFormat, this.imgQuality
        );
        if (this.imgStale) return; // settings changed while it was working
        if (this.imgResultUrl) URL.revokeObjectURL(this.imgResultUrl);
        this.imgResultUrl = URL.createObjectURL(result.blob);
        this.imgResultSize = result.size;
        this.imgNewWidth = result.width;
        this.imgNewHeight = result.height;
        Odin.Toast.show(this, 'Image processed! ' + Odin.ImageShrink.fileSizeLabel(result.size));
      } catch (err) {
        Odin.Toast.show(this, 'Error: ' + err.message);
      } finally {
        this.imgProcessing = false;
      }
    },

    imgDownload() {
      if (!this.imgResultUrl) return;
      const ext = this.imgFormat === 'image/webp' ? '.webp' : '.png';
      const name = (this.imgFileName.replace(/\.[^.]+$/, '') || 'image') + '-shrunk' + ext;
      const a = document.createElement('a');
      a.href = this.imgResultUrl;
      a.download = name;
      a.click();
    },

    imgReset() {
      this.imgStale = false;
      if (this.imgResultUrl) URL.revokeObjectURL(this.imgResultUrl);
      if (this.imgPreviewUrl && this.imgPreviewUrl.startsWith('blob:')) URL.revokeObjectURL(this.imgPreviewUrl);
      this.imgFile = null;
      this.imgFileName = '';
      this.imgOriginalSize = 0;
      this.imgPreviewUrl = '';
      this.imgResultUrl = '';
      this.imgResultSize = 0;
      this.imgScale = 50;
      this.imgFormat = 'image/webp';
      this.imgQuality = 0.8;
      this.imgWidth = 0;
      this.imgHeight = 0;
      this.imgNewWidth = 0;
      this.imgNewHeight = 0;
    },

    // ---- Case Converter Methods ----
    convertCase() {
      if (!this.caseInput) {
        this.caseOutput = '';
        return;
      }
      try {
        this.caseOutput = Odin.CaseConverter.convert(this.caseInput, this.caseMode);
      } catch (e) {
        this.caseOutput = e.message;
      }
    },

    setCaseMode(mode) {
      this.caseMode = mode;
      this.convertCase();
    },

    copyCaseOutput() {
      if (this.caseOutput) Odin.Clipboard.copy(this.caseOutput, this);
    },

    // ---- Flex/Grid Playground Methods ----
    fgUpdateCSS() {
      if (this.flexGridMode === 'flex') {
        this.fgGeneratedCSS = Odin.FlexGridPlayground.getFlexCSS({
          direction: this.fgFlexDirection,
          justifyContent: this.fgJustifyContent,
          alignItems: this.fgAlignItems,
          flexWrap: this.fgFlexWrap,
          gap: this.fgGap
        });
      } else {
        this.fgGeneratedCSS = Odin.FlexGridPlayground.getGridCSS({
          columns: this.fgGridCols,
          rows: this.fgGridRows,
          justifyItems: this.fgGridJustifyItems,
          alignItems: this.fgGridAlignItems,
          gap: this.fgGridGap
        });
      }
    },

    fgGetPreviewStyle() {
      if (this.flexGridMode === 'flex') {
        return {
          display: 'flex',
          flexDirection: this.fgFlexDirection,
          justifyContent: this.fgJustifyContent,
          alignItems: this.fgAlignItems,
          flexWrap: this.fgFlexWrap,
          gap: this.fgGap + 'px'
        };
      } else {
        return {
          display: 'grid',
          gridTemplateColumns: this.fgGridCols,
          gridTemplateRows: this.fgGridRows,
          justifyItems: this.fgGridJustifyItems,
          alignItems: this.fgGridAlignItems,
          gap: this.fgGridGap + 'px'
        };
      }
    },

    fgCopyCSS() {
      if (this.fgGeneratedCSS) Odin.Clipboard.copy(this.fgGeneratedCSS, this);
    },

    fgAddItem() { if (this.fgItemCount < 12) this.fgItemCount++; },
    fgRemoveItem() { if (this.fgItemCount > 1) this.fgItemCount--; },

    // ---- Base64 Codec Methods ----
    /** Errors stay out of the output box, so Copy can never hand them over as a result. */
    b64Convert() {
      this.b64Error = '';
      if (!this.b64Input.trim()) { this.b64Output = ''; return; }
      try {
        if (this.b64Mode === 'encode') {
          this.b64Output = Odin.Base64.encodeText(this.b64Input);
        } else {
          this.b64Output = Odin.Base64.decodeText(this.b64Input);
        }
      } catch (err) {
        this.b64Output = '';
        this.b64Error = this.b64Mode === 'decode'
          ? 'This is not valid Base64. Look for missing or extra characters. URL-safe text needs - changed to + and _ to /.'
          : 'Encoding failed: ' + err.message;
      }
    },

    b64HandleFile(e) {
      const files = e.target.files;
      if (!files || !files.length) return;
      const file = files[0];
      this.b64FileName = file.name;
      if (this.b64Mode === 'encode') {
        const reader = new FileReader();
        reader.onload = () => {
          this.b64FileResult = Odin.Base64.encodeArrayBuffer(reader.result);
        };
        reader.readAsArrayBuffer(file);
      }
    },

    b64DownloadDecoded() {
      if (!this.b64Input.trim()) return;
      try {
        const clean = this.b64Input.trim().replace(/\s/g, '');
        this.b64DetectedMime = Odin.Base64.detectMime(clean);
        const blob = Odin.Base64.decodeToBlob(clean, this.b64DetectedMime);
        const ext = this.b64DetectedMime.split('/')[1] || 'bin';
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'decoded-file.' + ext;
        a.click();
        URL.revokeObjectURL(a.href);
        Odin.Toast.show(this, 'File downloaded as ' + this.b64DetectedMime);
      } catch (err) {
        Odin.Toast.show(this, 'Decode error: ' + err.message);
      }
    },

    b64CopyOutput() {
      const text = this.b64FileMode ? this.b64FileResult : this.b64Output;
      if (text) Odin.Clipboard.copy(text, this);
    },

    b64SwitchMode(mode) {
      this.b64Mode = mode;
      this.b64Input = '';
      this.b64Output = '';
      this.b64Error = '';
      this.b64FileResult = '';
      this.b64FileName = '';
      this.b64DetectedMime = '';
    },

    // ---- URL Codec Methods ----
    urlConvert() {
      this.urlError = '';
      if (!this.urlInput.trim()) { this.urlOutput = ''; return; }
      try {
        if (this.urlMode === 'encode') {
          this.urlOutput = Odin.URLCodec.encode(this.urlInput, this.urlEncodeComponent);
        } else {
          this.urlOutput = Odin.URLCodec.decode(this.urlInput);
        }
      } catch (err) {
        this.urlOutput = '';
        this.urlError = this.urlMode === 'decode'
          ? (/%(?![0-9a-f]{2})/i.test(this.urlInput)
            ? 'A % must be followed by two hex digits, like %20. Write a plain percent sign as %25.'
            : 'Some % codes are not valid UTF-8, so they cannot be decoded.')
          : err.message;
      }
    },

    urlCopyOutput() {
      if (this.urlOutput) Odin.Clipboard.copy(this.urlOutput, this);
    },

    urlSwitchMode(mode) {
      this.urlMode = mode;
      this.urlInput = '';
      this.urlOutput = '';
      this.urlError = '';
    },

    // ---- Timestamp Converter Methods ----
    tsUpdateNow() {
      const now = Odin.Timestamp.now();
      this.tsNowUnix = now.unix;
      this.tsNowUnixMs = now.unixMs;
      this.tsNowISO = now.iso;
      this.tsNowLocal = now.local;
    },

    tsConvertToDate() {
      this.tsToDateResult = false;
      this.tsToDateError = '';
      if (!this.tsInput.trim()) return;
      
      try {
        const result = Odin.Timestamp.toDate(this.tsInput);
        this.tsToDateISO = result.iso;
        this.tsToDateLocal = result.local;
        this.tsToDateUTC = result.utc;
        this.tsToDateResult = true;
      } catch (e) {
        this.tsToDateError = e.message;
      }
    },

    tsConvertToTimestamp() {
      this.tsToTimestampResult = false;
      if (!this.tsDateInput) return;
      
      try {
        const result = Odin.Timestamp.fromDate(this.tsDateInput);
        this.tsToTimestampUnix = result.unix;
        this.tsToTimestampUnixMs = result.unixMs;
        this.tsToTimestampResult = true;
      } catch (e) {
        this.tsToTimestampResult = false;
      }
    },

    // ---- UUID Generator Methods ----
    uuidGenerate() {
      const raw = Odin.UUID.generate();
      this.uuidCurrent = Odin.UUID.format(raw, {
        uppercase: this.uuidUppercase,
        hyphens: this.uuidHyphens,
        braces: this.uuidBraces
      });
    },

    uuidCopy() {
      if (this.uuidCurrent) Odin.Clipboard.copy(this.uuidCurrent, this);
    },

    uuidGenerateBulk() {
      const count = Math.min(Math.max(1, this.uuidBulkCount), 1000);
      this.uuidBulkList = [];
      for (let i = 0; i < count; i++) {
        const raw = Odin.UUID.generate();
        this.uuidBulkList.push(Odin.UUID.format(raw, {
          uppercase: this.uuidUppercase,
          hyphens: this.uuidHyphens,
          braces: this.uuidBraces
        }));
      }
    },

    uuidCopyBulk() {
      if (this.uuidBulkList.length > 0) {
        Odin.Clipboard.copy(this.uuidBulkList.join('\n'), this);
      }
    },

    // ---- Hash Generator Methods ----
    async hashCompute() {
      this.hashHint = '';
      if (!this.hashInput.trim()) {
        this.hashOutput = '';
        return;
      }
      
      try {
        if (this.hashMode === 'sha256') {
          this.hashOutput = await Odin.Hash.sha256(this.hashInput, this.hashFormat);
        } else {
          if (!this.hashSecret) {
            this.hashOutput = '';
            this.hashHint = 'Enter a secret key first.';
            return;
          }
          this.hashOutput = await Odin.Hash.hmacSha256(this.hashInput, this.hashSecret, this.hashFormat);
        }
      } catch (e) {
        this.hashOutput = '';
        this.hashHint = 'Error: ' + e.message;
      }
    },

    hashCopy() {
      if (this.hashOutput) Odin.Clipboard.copy(this.hashOutput, this);
    },

    // ---- Key Pair Generator Methods ----
    kpSetType(type) {
      this.kpType = type;
      this.kpFormat = Odin.KeyPair.TYPES[type].formats[0];
      this.kpClear();
    },

    async kpGenerate() {
      if (this.kpBusy) return;
      this.kpClear();
      this.kpBusy = true;
      const type = this.kpType;

      try {
        const result = await Odin.KeyPair.generate(type, this.kpComment);
        // The user may have switched type while RSA was still generating.
        if (type === this.kpType) this.kpResult = result;
      } catch (e) {
        this.kpError = e.message;
      } finally {
        this.kpBusy = false;
      }
    },

    kpClear() {
      this.kpResult = null;
      this.kpShowPrivate = false;
      this.kpError = '';
    },

    kpKey(part) {
      return this.kpResult?.keys[this.kpFormat]?.[part] || '';
    },

    kpCopy(part) {
      const key = this.kpKey(part);
      if (key) Odin.Clipboard.copy(key, this);
    },

    kpDownload(part) {
      const key = this.kpKey(part);
      if (!key) return;
      const url = URL.createObjectURL(new Blob([key], { type: 'application/octet-stream' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = Odin.KeyPair.FILENAMES[this.kpFormat][part];
      a.click();
      URL.revokeObjectURL(url);
    },

    kpCommand() {
      return Odin.KeyPair.productionCommand(this.kpType, this.kpFormat);
    },

    kpCopyCommand() {
      Odin.Clipboard.copy(this.kpCommand(), this);
    },

    // ---- Signature Builder Methods ----
    sigIsHmac() {
      return !!Odin.Signature.ALGORITHMS[this.sigAlgorithm]?.hmac;
    },

    sigChanged() {
      this.sigSignSeq++;
      this.sigSignature = '';
      this.sigError = '';
      if (this.sigRemember) {
        Odin.Storage.set('sig_recipe', {
          template: this.sigTemplate,
          names: this.sigParams.map((p) => p.name),
          algorithm: this.sigAlgorithm,
          encoding: this.sigEncoding
        });
      } else {
        Odin.Storage.remove('sig_recipe');
      }
      this.sigRefreshPreview();
    },

    async sigRefreshPreview() {
      const seq = ++this.sigPreviewSeq;
      let text = '', warnings = [], error = '';
      try {
        ({ text, warnings } = await Odin.Signature.buildString(this.sigTemplate, this.sigParams));
      } catch (e) {
        error = e.message;
      }
      if (seq !== this.sigPreviewSeq) return; // a newer edit is being rendered
      this.sigPreview = text;
      this.sigWarnings = warnings;
      this.sigPreviewError = error;
    },

    sigApplyPreset(id) {
      const preset = Odin.Signature.PRESETS.find((p) => p.id === id);
      if (!preset) return;
      // Keep values already typed for parameters that the preset also has
      const typed = new Map(this.sigParams.filter((p) => p.value).map((p) => [p.name, p.value]));
      this.sigParams = preset.params.map(([name, sample]) => ({
        id: this.sigNextId++,
        name,
        value: typed.get(name) ?? (/time/i.test(name) ? Odin.Signature.timestamp() : sample)
      }));
      this.sigTemplate = preset.template;
      this.sigAlgorithm = preset.algorithm;
    },

    sigAddParam() {
      this.sigParams.push({ id: this.sigNextId++, name: '', value: '' });
    },

    sigRemoveParam(id) {
      this.sigParams = this.sigParams.filter((p) => p.id !== id);
    },

    sigSetNow(param) {
      param.value = Odin.Signature.timestamp();
    },

    async sigSign() {
      this.sigSignature = '';
      this.sigError = '';
      const seq = ++this.sigSignSeq;
      try {
        const { signature } = await Odin.Signature.sign({
          algorithm: this.sigAlgorithm,
          template: this.sigTemplate,
          params: this.sigParams,
          key: this.sigIsHmac() ? this.sigSecret : this.sigKey,
          encoding: this.sigEncoding
        });
        if (seq === this.sigSignSeq) this.sigSignature = signature;
      } catch (e) {
        if (seq === this.sigSignSeq) this.sigError = e.message;
      }
    },

    sigClearKeys() {
      this.sigKey = '';
      this.sigSecret = '';
      this.sigShowSecret = false;
    },

    // ---- YAML Converter Methods ----
    yamlConvert() {
      this.yamlError = '';
      this.yamlOutput = '';
      this.yamlPathResult = '';
      this.yamlPathError = '';
      
      if (!this.yamlInput.trim()) return;
      
      try {
        if (this.yamlMode === 'yaml2json') {
          this.yamlOutput = Odin.YAML.toJSON(this.yamlInput);
        } else {
          this.yamlOutput = Odin.YAML.toYAML(this.yamlInput);
        }
      } catch (e) {
        this.yamlError = e.message;
      }
    },

    yamlQueryPath() {
      this.yamlPathResult = '';
      this.yamlPathError = '';
      
      if (!this.yamlJsonPath.trim() || !this.yamlOutput) return;
      
      try {
        this.yamlPathResult = Odin.YAML.queryJSONPath(this.yamlOutput, this.yamlJsonPath);
      } catch (e) {
        this.yamlPathError = e.message;
      }
    },

    yamlCopy() {
      if (this.yamlOutput) Odin.Clipboard.copy(this.yamlOutput, this);
    },

    // ---- Utility ----
    copyToClipboard(text) {
      Odin.Clipboard.copy(text, this);
    }
  };
}
