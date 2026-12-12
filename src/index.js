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

// One regex for all elements, so a document is scanned once rather than once
// per element; as in HTML, tags start with `<` and a letter, and names end
// where HTML ends them, so custom elements like `font-awesome-icon` don’t
// match (and `frame` doesn’t match `frameset`)
const elementRegexes = compile(`<(${obsoleteElements.join('|')})(?=[\\s/>]|$)`);

// Tag-like spans (from `<` and a letter up to `>`), and, within them, quoted
// values to skip and obsolete attribute names preceded by whitespace; as in
// HTML’s tokenizer, quotes only delimit values right after `=`
const tagRegexes = compile(String.raw`<[a-z](?:[^>=]+|=\s*"[^"]*"|=\s*'[^']*'|=)*`);
const tagAttributeRegex = new RegExp(`=\\s*"[^"]*"|=\\s*'[^']*'|\\s(${obsoleteAttributes.join('|')})(?=[\\s/>=]|$)`, 'gi');

// Openers of regions not to check: comments, `textarea` and `title` (which
// hold text), and SVG and MathML (which have `image`, `align`, and the like
// of their own); group 2 marks self-closing tags, which open nothing
const regionRegexes = compile(String.raw`<!--|<(textarea|title|svg|math)(?=[\s/>])[^>]*?(\/?)>`);
const regionCloserRegexes = {
  '!--': compile('-->'),
  textarea: compile(String.raw`<\/textarea\s*>`),
  title: compile(String.raw`<\/title\s*>`),
  svg: compile(String.raw`<\/svg\s*>`),
  math: compile(String.raw`<\/math\s*>`),
};

/**
 * @typedef {{ jsx?: boolean }} Options
 * @typedef {'html' | 'jsx'} Mode
 */

/**
 * Return the start and end offsets of every region not to check, flat and in
 * order. Regions that are never closed are checked, as in code, an opener
 * may just be a string.
 *
 * @param {string} html
 * @param {Mode} mode
 * @returns {number[]}
 */
function findRegions(html, mode) {
  const regions = [];
  /** @type {Set<string>} */
  const unclosed = new Set();
  const regionRegex = new RegExp(regionRegexes[mode]);
  let m;
  while ((m = regionRegex.exec(html)) !== null) {
    if (m[2]) continue;
    const name = m[1] ? m[1].toLowerCase() : '!--';
    // Without a closer, later openers of the same name have none either
    if (unclosed.has(name)) continue;
    const closerRegex = regionCloserRegexes[/** @type {keyof typeof regionCloserRegexes} */ (name)][mode];
    closerRegex.lastIndex = regionRegex.lastIndex;
    const closer = closerRegex.exec(html);
    if (closer === null) {
      unclosed.add(name);
      continue;
    }
    // Comments are skipped whole, elements from after their start tag
    regions.push(m[1] ? regionRegex.lastIndex : m.index, closer.index);
    regionRegex.lastIndex = closerRegex.lastIndex;
  }
  return regions;
}

/**
 * Call `onMatch` with every match of `regex` that starts outside `regions`.
 * Stops early when `onMatch` returns false.
 *
 * @param {string} html
 * @param {RegExp} regex
 * @param {number[]} regions
 * @param {(m: RegExpExecArray) => (boolean | undefined)} onMatch
 */
function scan(html, regex, regions, onMatch) {
  // A copy per scan, as `lastIndex` is jumped past regions
  const scanRegex = new RegExp(regex);
  let i = 0;
  let m;
  while ((m = scanRegex.exec(html)) !== null) {
    while (i < regions.length && regions[i + 1] <= m.index) i += 2;
    if (i < regions.length && regions[i] <= m.index) {
      scanRegex.lastIndex = regions[i + 1];
      continue;
    }
    if (onMatch(m) === false) return;
  }
}

/**
 * Call `onFound` with the lowercase name and offset of every obsolete element.
 *
 * @param {string} html
 * @param {Mode} mode
 * @param {number[]} regions
 * @param {(name: string, offset: number) => void} onFound
 */
function scanElements(html, mode, regions, onFound) {
  scan(html, elementRegexes[mode], regions, m => {
    onFound(m[1].toLowerCase(), m.index);
  });
}

/**
 * Call `onFound` with the lowercase name and offset of every obsolete attribute.
 * Stops early when `onFound` returns false.
 *
 * @param {string} html
 * @param {Mode} mode
 * @param {number[]} regions
 * @param {(name: string, offset: number) => (boolean | undefined)} onFound
 */
function scanAttributes(html, mode, regions, onFound) {
  // One copy per scan rather than one per tag
  const attributeRegex = new RegExp(tagAttributeRegex);
  scan(html, tagRegexes[mode], regions, tag => scanTag(tag[0], tag.index, attributeRegex, onFound));
}

/**
 * Scan one tag for `scanAttributes`, returning false to stop. A function of its own
 * rather than an inner loop, which V8 would keep deoptimizing on every exit.
 *
 * @param {string} tag
 * @param {number} offset
 * @param {RegExp} attributeRegex
 * @param {(name: string, offset: number) => (boolean | undefined)} onFound
 * @returns {boolean}
 */
function scanTag(tag, offset, attributeRegex, onFound) {
  let m;
  while ((m = attributeRegex.exec(tag)) !== null) {
    if (m[1] && onFound(m[1].toLowerCase(), offset + m.index + 1) === false) return false;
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

  const mode = jsx ? 'jsx' : 'html';
  const regions = findRegions(html, mode);
  /** @type {{ name: string, offset: number }[]} */
  const elements = [];
  /** @type {{ name: string, offset: number }[]} */
  const attributes = [];

  scanElements(html, mode, regions, (name, offset) => {
    elements.push({ name, offset });
  });

  scanAttributes(html, mode, regions, (name, offset) => {
    attributes.push({ name, offset });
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

  const mode = jsx ? 'jsx' : 'html';
  const regions = findRegions(html, mode);

  /** @type {Set<string>} */
  const namesElements = new Set();
  scanElements(html, mode, regions, name => {
    namesElements.add(name);
  });

  /** @type {Set<string>} */
  const namesAttributes = new Set();
  scanAttributes(html, mode, regions, name => {
    namesAttributes.add(name);
    // Once every obsolete attribute is found, nothing can change the result
    return namesAttributes.size < obsoleteAttributes.length;
  });

  return {
    elements: obsoleteElements.filter(element => namesElements.has(element)),
    attributes: obsoleteAttributes.filter(attribute => namesAttributes.has(attribute)),
  };
}
