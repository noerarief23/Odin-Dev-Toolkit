## 2024-05-18 - String Manipulation Performance
**Learning:** In Javascript, using \`text.indexOf('\\n')\` in a loop to count occurrences is significantly faster (up to ~3-4x) than using the \`text.match(/\\n/g).length\` Regex method, especially for very large strings (e.g., 50k+ lines). Additionally, constructing long string sequences (like line numbers) using \`Array.from().join()\` has high memory allocation overhead; memoizing these repetitive string operations with an LRU cache significantly prevents main-thread blocking operations.
**Action:** Always prefer \`indexOf\` loops over Regex when counting single characters in long strings. Implement LRU caches for repetitive string allocations (like sequential line numbers) to improve code editor performance in frontend applications.

## 2024-05-18 - Buffer to Base64 Performance
**Learning:** Using a single character concatenation loop (`binary += String.fromCharCode(bytes[i])`) to convert an ArrayBuffer to a binary string before `btoa` encoding is extremely slow for large files (e.g. 5MB) and blocks the main thread. Directly using `String.fromCharCode.apply(null, bytes)` causes "Maximum Call Stack Size Exceeded" for large arrays. Chunking the array (e.g. using 32KB chunks `0x8000`) and applying `String.fromCharCode.apply` per chunk provides an massive speedup (~4x-10x) while avoiding call stack limits.
**Action:** When converting large ArrayBuffers/Uint8Arrays to strings, always chunk the data and use `String.fromCharCode.apply` rather than iterating and appending characters individually.

## 2024-05-18 - Case Converter Word Extraction
**Learning:** In Javascript, using a series of `.replace()` calls to insert spaces and normalize text, followed by `.split()` and `.filter()`, is slow and memory-intensive because each step allocates a new intermediate string. Extracting words directly using a single `.match(/[a-zA-Z0-9]+/g) || []` is functionally equivalent for word extraction and significantly faster (~50% execution time reduction) as it avoids all intermediate allocations.
**Action:** When extracting tokens or words from a string, favor direct `.match()` patterns over a pipeline of `.replace()`, `.trim()`, and `.split()` methods whenever possible to minimize memory allocations and improve performance.

## 2024-06-25 - HTML Escaping Performance
**Learning:** Using chained `.replace()` calls with regular expressions for HTML escaping requires traversing the string multiple times and allocates multiple intermediate strings in memory, causing significant overhead. Using an early-exit `.indexOf()` check combined with a single-pass iteration (`charCodeAt`) avoids intermediate memory allocations and provides a massive performance boost (up to 4-5x faster).
**Action:** When performing multiple string replacements on a hot path (like escaping characters), favor single-pass traversal loops and early-exit checks over chained regular expressions.

## 2024-07-26 - JWT Base64 Decoding Performance
**Learning:** In Javascript, mapping each character of a large Base64 decoded string to a URI component hex string via `.split('').map().join('')` before calling `decodeURIComponent` causes massive intermediate memory allocations and blocks the main thread. Using a `Uint8Array` initialized from `atob` and directly decoding it using `new TextDecoder().decode()` completely bypasses these intermediate allocations and provides a >20x speedup for large JWT payloads.
**Action:** When decoding large Base64-encoded strings (especially JSON payloads like in JWTs), construct a `Uint8Array` from the binary string and decode it with `TextDecoder` rather than concatenating escaped characters for `decodeURIComponent`.
## 2024-06-25 - Array Buffer Encoding Fix
**Learning:** We previously learned to use `String.fromCharCode.apply` with chunks for encoding `Uint8Array` to a binary string, as documented in memory. When implementing this, using `.slice()` is generally safer and more compatible than `.subarray()`, because `.slice()` works on both standard JavaScript arrays and TypedArrays, whereas `.subarray()` is exclusive to TypedArrays and `.byteLength` is exclusive to ArrayBuffers/TypedArrays.
**Action:** When applying the chunking optimization for arrays, favor `bytes.length` and `bytes.slice()` to ensure compatibility if a regular Array of numbers is passed instead of a strict TypedArray.
## 2025-01-20 - JWT Base64 Decoding Fallback Edge Case
**Learning:** When optimizing Base64 decoding in JWT payloads by swapping `decodeURIComponent` for `new TextDecoder()`, you must pass the `{ fatal: true }` option. Otherwise, `TextDecoder` will silently replace invalid characters instead of throwing an error, breaking the fallback behavior intended for invalid inputs.
**Action:** Always verify error-throwing behavior when replacing built-in parsers with `TextDecoder`. Use `{ fatal: true }` to maintain parity with `decodeURIComponent`'s URIError.

## 2024-06-29 - Regex Match vs Replace Pipeline Performance
**Learning:** In Javascript, extracting words from CamelCase/PascalCase/snake_case strings using a pipeline of `.replace(/([a-z])([A-Z])/g, '$1 $2')` followed by `.match(/[a-zA-Z0-9]+/g)` is significantly slower (~75% more execution time) than extracting words directly using a single well-crafted `.match(/[A-Z]+(?![a-z])|[A-Z]?[a-z0-9]+/g)` call. The pipeline approach forces the JavaScript engine to allocate multiple intermediate strings and perform multi-pass scanning, whereas the single `.match()` avoids intermediate allocations completely.
**Action:** When extracting tokens or words from a string, favor direct `.match()` patterns over a pipeline of `.replace()`, `.trim()`, and `.split()` methods whenever possible to minimize memory allocations and heavily improve performance.
## 2024-05-24 - Case Conversion Token Extraction Optimization
**Learning:** Using multiple intermediate `.replace()` calls to insert spaces before splitting/matching tokens creates large intermediate string allocations that heavily block the main thread and impact performance.
**Action:** Favor direct `.match()` patterns like `/[A-Z]+(?![a-z])|[A-Z]?[a-z0-9]+/g` to extract tokens in a single pass without intermediate allocations.
## 2025-01-20 - Byte-to-Hex String Conversion Overhead
**Learning:** Using `Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')` for converting large byte arrays or binary strings to hex strings is significantly slow due to high intermediate memory allocation (arrays, strings) and closure overhead per byte.
**Action:** Always favor a single-pass `for` loop with a precomputed 256-element hex string lookup map (`_hexMap[byte]`) for ~10x performance improvements when converting bytes to hex.

## 2024-08-01 - Array to Hex Conversion Performance
**Learning:** Using `Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')` for byte array to hex string conversion creates significant performance overhead due to closure allocation and intermediate array creation. Precomputing a 256-element lookup map (`_hexMap`) and iterating over the bytes with a simple `for` loop to concatenate strings provides an enormous speedup (~10x faster) and avoids unnecessary allocations.
**Action:** Always prefer a precomputed lookup map and a simple `for` loop for `Uint8Array` to Hex conversions, especially in hot paths like UUID generation or Hash formatting.
## 2024-05-25 - Object Iteration Performance
**Learning:** When iterating over object properties in performance-critical code paths (like merging arrays of large objects), using `Object.entries()` creates significant memory garbage because it dynamically allocates an array of `[key, value]` arrays.
**Action:** Prefer a traditional `for...in` loop combined with an `Object.prototype.hasOwnProperty.call()` check over `Object.entries()` to avoid intermediate array allocations and massively reduce execution time (~2x speedup for large objects).

## 2024-07-06 - [Avoid closure and intermediate array allocation in tight iterations]
**Learning:** Using `Array.prototype.forEach` and `Object.entries().forEach()` inside heavily recursive serialization logic (like JSON to YAML conversion) causes noticeable performance bottlenecks due to intermediate array allocations (`[key, value]`) and callback function closure overhead.
**Action:** When writing performance-sensitive iterative code, use traditional `for` loops for arrays and `for...in` loops (with `hasOwnProperty.call()`) for objects to dramatically reduce memory pressure and execution time.

## 2024-05-18 - Case Conversion Delegation
**Learning:** `Odin.ModelGen` previously duplicated the case conversion logic from `Odin.CaseConverter`, but used an older, slower method involving multiple `replace().split()` calls. Using a single `match()` regex as seen in `Odin.CaseConverter` significantly reduces intermediate string allocations.
**Action:** Always delegate case conversion utilities to the highly optimized `Odin.CaseConverter` rather than reimplementing them, improving both performance and code reuse.

## 2025-01-20 - Object Entries Memory Allocation in JSON Parsing
**Learning:** Using `Object.entries()` inside recursive parsing logic (such as generating code from large JSON objects in `Odin.ModelGen._parseObject`) causes significant performance bottlenecks because it dynamically allocates a new intermediate array `[key, value]` for every property iterated. For large schemas or deep objects, this creates severe memory garbage and execution overhead.
**Action:** Always replace `Object.entries()` with a traditional `for...in` loop and an explicit `Object.prototype.hasOwnProperty.call(obj, key)` check in performance-critical iteration paths to eliminate the intermediate array allocations and improve execution speed.
## 2025-01-20 - Object Sorting Performance via Traditional Loops
**Learning:** In heavily recursive object sorting functions like `_sortObject`, using `Array.prototype.map()` and `Array.prototype.reduce()` introduces significant closure overhead and intermediate allocation. Replacing them with pre-allocated arrays and traditional `for` loops avoids this overhead, dramatically speeding up recursive traversal (measured ~2.6x faster).
**Action:** When writing performance-sensitive recursive object traversal/sorting, favor traditional `for` loops over array iteration methods (`map`/`reduce`) to eliminate closure allocation and function call overhead.

## 2026-07-09 - Prism HTML Sanitization Optimization
**Learning:** Using chained `.replace(/</g, '&lt;').replace(/>/g, '&gt;')` calls inside loops for sanitizing Prism HTML string fragments creates massive performance overhead due to intermediate string and regex allocations. Using an early-exit `indexOf` check to avoid the string splitting step altogether if there are no angle brackets, combined with a single-pass string iteration (`charCodeAt`) for the replacement logic, dramatically speeds up sanitization (often ~40-50% faster) and prevents UI blocking on large code snippets.
**Action:** When performing HTML escaping or replacements within high-frequency loops, favor early-exit checks and single-pass iteration loops over chained `.replace()` regexes to minimize string allocations and overhead.

## 2024-05-18 - Render Diff HTML String Builder
**Learning:** In Javascript, using `Array.prototype.map().join('')` to generate HTML strings creates unnecessary intermediate array allocations, closures, and takes more execution time. Using a traditional `for` loop and string concatenation is much faster.
**Action:** When rendering large lists of UI elements or strings, favor traditional `for` loops with string concatenation (`+=`) over array `.map().join('')` for improved performance.
## 2025-01-20 - HTML Rendering Array Allocation Overhead
**Learning:** Using chained `.map().join('')` for generating large HTML strings (such as in `Odin.DiffChecker._renderDiff`) is significantly slow due to intermediate array allocations and closure overhead per item.
**Action:** Always favor a traditional `for` loop with string concatenation (`+=`) when rendering large lists of UI elements or HTML strings dynamically to avoid intermediate allocations and speed up render time.

## 2025-01-20 - String `.trimStart()` Allocation in High-Frequency Loops
**Learning:** Using `line.length - line.trimStart().length` to count leading spaces in a string (such as indentation parsing in YAML) causes severe performance degradation in high-frequency loops. The `.trimStart()` method allocates a new string in memory every time it is called, generating immense intermediate garbage collection overhead for files with thousands of lines. A simple `while` loop with `charCodeAt(i) === 32` achieves the exact same result while completely avoiding allocations, proving to be over ~2.7x faster.
**Action:** When calculating indentation or counting leading characters on high-frequency paths (like parsers or serializers), use a direct `charCodeAt` loop instead of `trim()` or `trimStart()` to prevent massive memory allocation and improve execution speed.

## 2025-01-20 - Regex Match Reconstruction Array Allocation Overhead
**Learning:** In Javascript, using `Array.prototype.map()` combined with the array spread operator (`[m.fullMatch, ...m.groups]`) to rebuild thousands of simulated regex matches (e.g., from Web Worker messages) creates massive intermediate array and closure allocations, severely blocking the main thread.
**Action:** Replace array `.map()` and spread syntax with pre-allocated arrays (`new Array(length)`) and nested traditional `for` loops to manually copy items. This avoids dynamic array resizing and closure allocation overhead, resulting in a ~15x performance speedup in high-frequency iterations.
## 2026-07-19 - Go Struct Generation Format Alignment Array Allocation
**Learning:** In code generators like `Odin.ModelGen.generateGo`, finding the maximum field length for alignment using chained `.map()` and `Math.max(...array.map())` on dynamically sized arrays creates significant intermediate array allocations and closure overhead per property. An empty array spread into `Math.max` also creates a risk of evaluating to `-Infinity`.
**Action:** When formatting arrays of generated properties, calculate lengths inline within a traditional `for` loop using a pre-allocated array instead of mapping multiple times. This eliminates intermediate allocations and handles empty arrays safely by initializing the max values to `0`.

## 2026-07-18 - Array map with Math.max spread Allocation
**Learning:** Using `Math.max(...array.map())` on a dynamically sized array not only incurs intermediate array allocations and closure execution overhead, but it can also hit stack size limits for extremely large arrays, and evaluate to `-Infinity` if the array happens to be empty. This pattern in code generators (like `Odin.ModelGen`) causes severe garbage collection and execution pauses.
**Action:** Avoid `.map()` and the spread operator for sizing calculations. Instead, use a pre-allocated array (e.g. `new Array(numProps)`) with a traditional `for` loop and track max values manually (e.g., `if (val > max) max = val`).
## 2024-05-25 - Avoid Chained Map and Spread Math.max
**Learning:** When dynamically formatting arrays or properties into code strings (e.g., in code generators), avoid chained `.map()` and `Math.max(...array.map())` calls. They create severe memory pressure and main-thread blocking by dynamically allocating intermediate arrays.
**Action:** Favor pre-allocated arrays and traditional `for` loops to process the data and compute maximum values concurrently without intermediate array allocations or spread operator overhead.
## 2025-01-20 - String Array Mapping Allocation in Generator Loops
**Learning:** Using chained `.map()` and `Math.max(...array.map())` calls inside generator logic (such as in `Odin.ModelGen._genGo` and `_genPhp`) creates severe memory pressure and main-thread blocking due to multiple intermediate arrays being created and immediately garbage collected, taking over ~20% more execution time for large JSON objects.
**Action:** When dynamically formatting arrays or properties into code strings, favor pre-allocated arrays (`new Array(length)`) combined with traditional `for` loops rather than using `.map()` or spread operators, preserving high performance during serialization.

## 2026-07-21 - Array processing chains allocation overhead
**Learning:** Processing arrays with multiple chained iteration methods (e.g., `.forEach()`, `.filter()`, `.reduce()`) creates noticeable performance bottlenecks because it triggers multiple array traversals, intermediate array allocations (like the result array from `.filter()`), and closure function overhead for each item per chain step.
**Action:** Combine multi-step array processing logic into a single-pass traditional `for` loop to avoid unnecessary multiple array traversals, intermediate array allocations, and closure overhead.
## 2026-07-20 - Optimize Array Processing in Markdown Generation
**Learning:** Using chained `.forEach`, `.filter`, and `.reduce` on arrays of objects causes unnecessary multiple passes, intermediate array allocations, and closure overhead.
**Action:** Combine these operations into a single-pass traditional `for` loop to significantly reduce overhead and speed up execution.

## 2025-01-20 - Storage JSON Cache Allocation Overhead
**Learning:** In client-side JavaScript applications, synchronous `localStorage.getItem` and `JSON.parse` operations block the main thread. Accessing these within high-frequency loops (e.g. `setInterval`, or reactive getters like Alpine.js) creates severe overhead. Caching the parsed result in memory dramatically improves render performance.
**Action:** When a stored value is accessed frequently, cache the parsed object in a property and explicitly invalidate the cache only on settings updates rather than reading from `localStorage` continuously.
## 2026-07-27 - App Initialization Performance
**Learning:** In client-side JavaScript applications, avoid synchronous `localStorage.getItem` and `JSON.parse` operations inside high-frequency loops or app startup functions like Alpine.js reactive state initialization, as they cause severe main-thread blocking. Caching the parsed object in a local variable prevents redundant synchronous blocking.
**Action:** When initializing a reactive app state (e.g., an Alpine.js data object), cache the results of expensive synchronous operations like `localStorage.getItem` and `JSON.parse` into local variables if they are used multiple times.
## 2026-07-26 - Cache LocalStorage Reads During App Init
**Learning:** Calling methods that read from `localStorage` and perform `JSON.parse` multiple times during the reactive app initialization (e.g., in `odinApp()` data function) causes unnecessary synchronous blocking on the main thread.
**Action:** Extract the results of expensive synchronous reads (like `Odin.Pomodoro.loadCustomDurations()` and `Odin.Pomodoro.getTodayLog()`) into local variables at the top of the initialization function, and reference the variables when constructing the state object.
## 2024-07-31 - Pomodoro Active Timer I/O Overhead
**Learning:** In Javascript, calling `localStorage.getItem` and `JSON.parse` synchronously in high-frequency loops like `setInterval` (e.g., every 250ms for a timer) causes unnecessary I/O overhead and main thread blocking, which can drop frames. When the Pomodoro timer UI polled for the active mode's label and color, it was dynamically rebuilding the modes object from localStorage on every tick.
**Action:** When properties derived from `localStorage` are accessed frequently on a hot path, cache the parsed object in memory and manually invalidate the cache only when the settings are explicitly updated.
## 2026-07-22 - Myers LCS Trace Memory Complexity Optimization
**Learning:** In the O(ND) Myers Diff Algorithm, cloning the entire state array `v` (size `2 * MAX + 1`) at every step `d` inside the main loop creates an `O(MAX^2)` memory space complexity, causing massive garbage collection overhead and blocking the main thread for large inputs.
**Action:** When saving state history (the trace) for dynamic programming algorithms like Myers LCS, slice only the actively used boundaries of the state array (e.g., `[-d-1, d+1]`). This reduces memory complexity from `O(MAX^2)` to `O(d^2)` and dramatically speeds up execution.
## 2025-01-20 - Myers Diff Array Cloning Memory Leak
**Learning:** In the O(ND) Myers diff algorithm, cloning the entire state array `v` at every step (`v.slice()`) creates massive memory space complexity of O(MAX^2). For large files, this leads to heavy garbage collection pauses. Furthermore, negative start indices passed to `slice()` will wrap around from the end of the array, causing silent bugs instead of errors.
**Action:** Always slice only the actively used boundaries of the array (e.g. `[-d-1, d+1]`) to reduce space complexity to O(d^2), and explicitly clamp the start index to `0` (e.g., `Math.max(0, start)`) to prevent negative wraparound.

## 2025-01-20 - Optimize Myers Diff Array Cloning Overhead
**Learning:** In dynamic programming algorithms like the O(ND) Myers diff, blindly cloning the entire state array at every step (e.g., `v.slice()`) leads to `O(MAX^2)` space complexity and massive garbage collection overhead. Since the algorithm only updates elements within the boundary of `[-d, d]` at each step `d`, only that specific boundary needs to be saved.
**Action:** When implementing algorithms that store history per step, slice only the actively used boundaries of the state array (e.g., `v.slice(Math.max(0, offset - d - 1), offset + d + 2)`). This reduces memory space complexity from `O(MAX^2)` to `O(d^2)` and prevents main-thread blocking on large inputs.
## 2026-07-22 - Myers LCS Diff Memory Optimization
**Learning:** In dynamic programming algorithms like the O(ND) Myers Diff algorithm, caching the entire state array `v.slice()` at every iteration of `d` allocates O(MAX) memory per step. This results in an overall O(MAX^2) space complexity that severely degrades performance and causes massive garbage collection pauses for large files.
**Action:** When saving state in dynamic programming algorithms, slice and store only the actively modified or accessed boundaries (e.g., `[offset - d - 1, offset + d + 2]`) to reduce space complexity from O(MAX^2) to O(d^2) and prevent severe GC overhead.
## 2024-05-18 - Myers Diff Space Complexity
**Learning:** When implementing dynamic programming algorithms like the O(ND) Myers diff, cloning the entire state array at every step causes O(MAX^2) space complexity, massive garbage collection overhead, and possible OOM errors. Additionally, dynamically slicing TypedArrays with negative indices causes them to extract from the end of the array.
**Action:** Slice only the actively used boundaries (e.g., `[-d-1, d+1]`) to reduce space complexity to O(d^2), and always explicitly clamp the lower bound to 0 (e.g., `Math.max(0, startIndex)`) to prevent negative indices.
## 2026-08-01 - Myers Diff State Array Space Complexity
**Learning:** In the O(ND) Myers diff algorithm implementation, cloning the entire dynamic programming state array (`v.slice()`) inside the main trace loop causes massive memory allocation and garbage collection overhead, leading to O(MAX^2) space complexity where MAX = N + M. This severely bottlenecks performance for large strings.
**Action:** When implementing or optimizing DP trace arrays like Myers Diff, slice only the actively used boundaries of the array (e.g., `[-d-1, d+1]`). Crucially, clamp the lower bound to 0 (e.g., `Math.max(0, offset - d - 1)`) to prevent negative indices, which cause `slice` to mistakenly extract from the end of the array, returning corrupted state and increasing overhead. This reduces space complexity to O(d^2) and significantly improves performance.

## 2026-07-22 - Myers Diff Algorithm Array Slicing
**Learning:** In the O(ND) Myers diff algorithm, saving the state trace array `v` (of size `2*MAX+1`) at every step via `v.slice()` allocates memory equal to O(MAX^2). This creates significant memory pressure and garbage collection overhead, slowing down large text diffs.
**Action:** Instead of copying the entire `v` array on each step, slice only the active boundaries of the DP array which corresponds to `[-d-1, d+1]` bounds using `v.slice(offset - d - 1, offset + d + 2)`. This reduces memory allocation space complexity to O(d^2) resulting in massive performance improvements without changing the core algorithmic logic.

## 2024-05-18 - JSON Validation Redundant Parsing Optimization
**Learning:** When validating JSON input, calling `JSON.parse` twice on the same string (e.g., once for validation and once for processing) causes unnecessary synchronous main-thread blocking, which can cause significant performance overhead for large payload strings.
**Action:** Modify the validation function to return the successfully parsed object alongside the validation status, and reuse the parsed object in the caller to prevent redundant synchronous main-thread blocking.
## 2025-01-20 - Redundant JSON Parse in Validation Chains
**Learning:** Calling `JSON.parse` twice on the same large user input string—once to validate it, and immediately again to process it (e.g., stringify it)—creates severe and unnecessary synchronous main-thread blocking.
**Action:** When validating JSON input, have the validation function return the successfully parsed object on success. Reuse this cached object in subsequent processing steps instead of re-parsing the original raw string.

## 2024-05-30 - TypedArray Subarray Allocation Overhead
**Learning:** When chunking or splitting `Uint8Array` or other TypedArrays, using `.slice()` creates a new array and copies the underlying memory, causing unnecessary allocations and garbage collection overhead.
**Action:** Use `.subarray()` instead of `.slice()` when working with TypedArrays to return a lightweight view of the same underlying memory buffer, significantly improving performance and reducing memory pressure when processing large buffers.
## 2024-05-30 - String Concatenation vs Array Join
**Learning:** When generating large strings sequentially (like line numbers), traditional `for` loops with string concatenation (`+=`) outperform intermediate array allocations combined with `.join('')`. It significantly reduces memory allocation and is almost 2x faster for large blocks of text, avoiding garbage collection overhead.
**Action:** When generating large HTML strings or rendering lists of UI elements dynamically in JavaScript, favor using a traditional `for` loop with string concatenation (`+=`) instead of chaining `Array.prototype.map().join('')`.

## 2026-08-01 - Redundant XML DOMParser Optimization
**Learning:** Calling `new DOMParser().parseFromString()` multiple times on the same XML string—once to validate it, and again to format/beautify it—creates unnecessary synchronous main-thread blocking overhead. When hooked to an Alpine.js `@input.debounce` handler on a code editor, this severely degraded performance for large XML payloads.
**Action:** When validating XML input, have the validation function return the successfully parsed `xmlDoc` document on success. Reuse this cached document in subsequent formatting steps instead of re-parsing the original raw string. Note: Ensure you do NOT leak the raw `DOMDocument` into reactive states (like Vue/Alpine) to prevent massive memory leaks.

## 2024-05-31 - ImageShrink Base64 Memory Allocation
**Learning:** Using `FileReader.readAsDataURL` to read large image files directly into memory creates massive Base64 strings. This allocates huge amounts of memory and synchronously blocks the main thread, causing severe UI freezes.
**Action:** When loading local files for image preview or processing (like drawing to a Canvas), always use `URL.createObjectURL(file)`. This creates a lightweight, memory-efficient blob reference that decodes asynchronously without blocking the main thread. Remember to clean up using `URL.revokeObjectURL(url)`.


## 2024-08-28 - Optimize High-Frequency Intervals
**Learning:** High-frequency intervals (e.g., `setInterval` running every 250ms) that blindly assign reactive states and update DOM elements like `document.title` cause severe redundant re-renders and repaints, especially in frameworks like Alpine.js, when the visible value changes less frequently (e.g., every 1 second).
**Action:** Always wrap reactive state assignments and DOM updates inside high-frequency loops in an equality check (`if (oldValue !== newValue)`) to prevent unnecessary work.

## 2026-12-22 - Lucide createIcons() re-renders already rendered icons
**Learning:** Lucide copies `data-lucide` onto the `<svg>` it creates, so every later `lucide.createIcons()` matches and replaces all rendered icons again (106 per tool switch here). The theme icon relies on a bound `:data-lucide` to swap, so rendered SVGs cannot simply be skipped.
**Action:** Call `Odin.Utils.renderIcons()` instead of `lucide.createIcons()`; it removes the attribute after rendering.

## 2026-12-23 - Reassigning an x-for array re-renders every row, even when nothing changed
**Learning:** `jsonRefresh()` rebuilt the sidebar rows and reassigned them on every selection, page change and form edit. At 5000 rows Alpine took ~3s to re-evaluate identical rows, while building them took ~7ms. Removing the duplicate Prism highlight on Form/Table switch (the other suspect) had no measurable effect.
**Action:** For large `x-for` lists, compare the new data with what is shown and skip the assignment when equal. Measure the DOM update, not just the JavaScript that builds the data.
