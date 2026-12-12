// Obsolete or proprietary HTML elements
export const obsoleteElements = Object.freeze([
  'acronym', 'applet', 'basefont', 'bgsound', 'big', 'blink', 'center', 'command', 'content', 'dir', 'element', 'font', 'frame', 'frameset', 'image', 'isindex', 'keygen', 'listing', 'marquee', 'menuitem', 'multicol', 'nextid', 'nobr', 'noembed', 'noframes', 'param', 'plaintext', 'rb', 'rtc', 'shadow', 'spacer', 'strike', 'tt', 'xmp'
]);

// Obsolete or proprietary HTML attributes
export const obsoleteAttributes = Object.freeze([
  'align', 'background', 'bgcolor', 'border', 'frameborder', 'hspace', 'marginheight', 'marginwidth', 'noshade', 'nowrap', 'scrolling', 'valign', 'vspace'
]);

/**
 * Compile `source` for HTML, where names are case-insensitive, and for JSX,
 * where capitalized names are components rather than HTML.
 *
 * @param {string} source
 * @returns {{ html: RegExp, jsx: RegExp }}
 */
const compile = source => ({ html: new RegExp(source, 'gi'), jsx: new RegExp(source, 'g') });

const obsoleteElementSet = new Set(obsoleteElements);

// Comments, and tags from `<` and a letter up to `>`, so the document is walked
// once for elements, attributes, and regions not to check; names end where HTML
// ends them, so custom elements like `font-awesome-icon` don’t match
// (and `frame` doesn’t match `frameset`); as in HTML’s tokenizer, quotes only
// delimit values right after `=`; as nothing after the name is required, no tag
// is searched for again from a later position
const tokenRegex = /<!--|<([a-zA-Z][^\s/>]*)(?:[^>=]+|=\s*"[^"]*"|=\s*'[^']*'|=)*>?/g;

// Within tags, quoted values to skip and obsolete attribute names preceded by whitespace
const tagAttributeRegex = new RegExp(`=\\s*"[^"]*"|=\\s*'[^']*'|\\s(${obsoleteAttributes.join('|')})(?=[\\s/>=]|$)`, 'gi');

// Elements whose content isn’t checked: `textarea` and `title` hold text,
// and SVG and MathML have `image`, `align`, and the like of their own
const regionElements = new Set(['textarea', 'title', 'svg', 'math']);

// Elements whose content is checked but, being code, can’t open regions
const codeElements = new Set(['script', 'style']);

const closerRegexes = {
  '!--': compile('-->'),
  textarea: compile(String.raw`<\/textarea\s*>`),
  title: compile(String.raw`<\/title\s*>`),
  svg: compile(String.raw`<\/svg\s*>`),
  math: compile(String.raw`<\/math\s*>`),
  script: compile(String.raw`<\/script\s*>`),
  style: compile(String.raw`<\/style\s*>`),
};

// SVG’s `foreignObject` holds HTML, which is checked
const foreignObjectRegexes = compile(String.raw`<foreignObject(?=[\s/>])[^>]*>?|<\/foreignObject\s*>`);

/**
 * @typedef {{ jsx?: boolean }} Options
 * @typedef {'html' | 'jsx'} Mode
 * @typedef {(kind: 'element' | 'attribute', name: string, offset: number) => (boolean | undefined)} OnFound
 */

/**
 * Call `onFound` with the kind, lowercase name, and offset of every obsolete
 * element and attribute. Stops early when `onFound` returns false. Regions
 * that are never closed are checked, as in code, an opener may just be a string.
 *
 * @param {string} html
 * @param {Mode} mode
 * @param {OnFound} onFound
 */
function scanMarkup(html, mode, onFound) {
  const scanRegex = new RegExp(tokenRegex);
  // One copy per scan rather than one per tag
  const attributeRegex = new RegExp(tagAttributeRegex);
  /** @type {Set<string>} */
  const unclosed = new Set();
  // Start and end offsets of SVG content to skip, flat and in order
  /** @type {number[]} */
  const regions = [];
  let i = 0;
  // Where the current `script` or `style` content ends
  let codeEnd = -1;
  let m;
  while ((m = scanRegex.exec(html)) !== null) {
    while (i < regions.length && regions[i + 1] <= m.index) i += 2;
    if (i < regions.length && regions[i] <= m.index) {
      scanRegex.lastIndex = regions[i + 1];
      continue;
    }
    const inCode = m.index < codeEnd;
    let name = '!--';
    if (m[1] !== undefined) {
      // In JSX, capitalized names (like `Image` or `Title`) are components
      if (mode === 'jsx' && m[1][0] < 'a') continue;
      name = mode === 'html' ? m[1].toLowerCase() : m[1];
      if (obsoleteElementSet.has(name) && onFound('element', name, m.index) === false) return;
      if (!scanTag(m[0], m.index, attributeRegex, onFound)) return;
      if (!regionElements.has(name) && !codeElements.has(name)) continue;
      if (!m[0].endsWith('>') || m[0].endsWith('/>')) continue;
    }
    // Without a closer, later openers of the same name have none either
    if (inCode || unclosed.has(name)) continue;
    const closerRegex = closerRegexes[/** @type {keyof typeof closerRegexes} */ (name)][mode];
    closerRegex.lastIndex = scanRegex.lastIndex;
    const closer = closerRegex.exec(html);
    if (closer === null) {
      unclosed.add(name);
    } else if (codeElements.has(name)) {
      codeEnd = closer.index;
    } else if (name === 'svg') {
      pushSvgRegions(regions, html, scanRegex.lastIndex, closer.index, mode);
    } else {
      // Comments are skipped whole, elements from after their start tag
      scanRegex.lastIndex = closerRegex.lastIndex;
    }
  }
}

/**
 * Push the start and end offsets of SVG content from `start` to `end`,
 * leaving out the content of `foreignObject` elements.
 *
 * @param {number[]} regions
 * @param {string} html
 * @param {number} start
 * @param {number} end
 * @param {Mode} mode
 */
function pushSvgRegions(regions, html, start, end, mode) {
  // A slice, so the search ends with the SVG content
  const content = html.slice(start, end);
  const foreignObjectRegex = new RegExp(foreignObjectRegexes[mode]);
  // Where the current SVG span starts, or -1 within `foreignObject`
  let from = 0;
  let m;
  while ((m = foreignObjectRegex.exec(content)) !== null) {
    if (m[0][1] === '/') {
      if (from === -1) from = m.index;
    } else if (from !== -1 && m[0].endsWith('>') && !m[0].endsWith('/>')) {
      regions.push(start + from, start + foreignObjectRegex.lastIndex);
      from = -1;
    }
  }
  if (from !== -1) regions.push(start + from, end);
}

/**
 * Scan one tag for `scanMarkup`, returning false to stop. A function of its own
 * rather than an inner loop, which V8 would keep deoptimizing on every exit.
 *
 * @param {string} tag
 * @param {number} offset
 * @param {RegExp} attributeRegex
 * @param {OnFound} onFound
 * @returns {boolean}
 */
function scanTag(tag, offset, attributeRegex, onFound) {
  let m;
  while ((m = attributeRegex.exec(tag)) !== null) {
    if (m[1] && onFound('attribute', m[1].toLowerCase(), offset + m.index + 1) === false) return false;
  }
  return true;
}

/**
 * Return a function mapping a character offset to its 1-based line and column.
 *
 * @param {string} html
 * @returns {(offset: number) => { line: number, col: number }}
 */
function positionFinder(html) {
  const starts = [0];
  for (let i = html.indexOf('\n'); i !== -1; i = html.indexOf('\n', i + 1)) starts.push(i + 1);
  return offset => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo + 1, col: offset - starts[lo] + 1 };
  };
}

/**
 * @typedef {{ name: string, line: number, col: number }} Occurrence
 */

/**
 * Locate every obsolete and proprietary element and attribute in an HTML string, sorted by position.
 *
 * @param {string} html
 * @param {Options} [options]
 * @returns {{ elements: Occurrence[], attributes: Occurrence[] }}
 */
export function locateMarkup(html, { jsx = false } = {}) {
  if (typeof html !== 'string') throw new TypeError('`html` must be a string');

  /** @type {{ name: string, offset: number }[]} */
  const elements = [];
  /** @type {{ name: string, offset: number }[]} */
  const attributes = [];

  scanMarkup(html, jsx ? 'jsx' : 'html', (kind, name, offset) => {
    (kind === 'element' ? elements : attributes).push({ name, offset });
  });

  // The line index is a scan of its own, so clean documents skip it
  if (elements.length === 0 && attributes.length === 0) return { elements: [], attributes: [] };

  const positionAt = positionFinder(html);
  /** @type {(a: { offset: number }, b: { offset: number }) => number} */
  const byOffset = (a, b) => a.offset - b.offset;
  /** @type {(found: { name: string, offset: number }[]) => Occurrence[]} */
  const toOccurrences = found => found.sort(byOffset).map(({ name, offset }) => ({ name, ...positionAt(offset) }));

  return { elements: toOccurrences(elements), attributes: toOccurrences(attributes) };
}

/**
 * Check an HTML string for obsolete and proprietary elements and attributes.
 *
 * @param {string} html
 * @param {Options} [options]
 * @returns {{ elements: string[], attributes: string[] }}
 */
export function checkMarkup(html, { jsx = false } = {}) {
  if (typeof html !== 'string') throw new TypeError('`html` must be a string');

  /** @type {Set<string>} */
  const namesElements = new Set();
  /** @type {Set<string>} */
  const namesAttributes = new Set();
  scanMarkup(html, jsx ? 'jsx' : 'html', (kind, name) => {
    (kind === 'element' ? namesElements : namesAttributes).add(name);
    // Once everything obsolete is found, nothing can change the result
    return namesElements.size < obsoleteElements.length || namesAttributes.size < obsoleteAttributes.length;
  });

  return {
    elements: obsoleteElements.filter(element => namesElements.has(element)),
    attributes: obsoleteAttributes.filter(attribute => namesAttributes.has(attribute)),
  };
}