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

// In JSX, prop expressions are skipped as values when they hold no markup
// and at most one level of nested braces; others are scanned as tag text
const jsxStringSource = String.raw`"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\x60(?:[^\x60\\]|\\.)*\x60`;
const jsxExpressionPartSource = String.raw`[^{}<"'\x60]|<(?![a-zA-Z])|${jsxStringSource}`;
const jsxExpressionSource = String.raw`=\s*\{(?:${jsxExpressionPartSource}|\{(?:${jsxExpressionPartSource})*\})*\}`;

// Comments, start tags, and end tags, from `<` and a letter up to `>`, so the
// document is walked once for elements, attributes, and what not to check;
// names end where HTML ends them, so custom elements like `font-awesome-icon`
// don’t match (and `frame` doesn’t match `frameset`); as in HTML’s tokenizer,
// quotes only delimit values right after `=`; as nothing after the name is
// required, no tag is searched for again from a later position; in JSX, tags
// also end before nested tags (like `<Box icon={<center />}>`)
const startTagSources = {
  html: String.raw`<!--|<([a-zA-Z][^\s/>]*)(?:[^>=]+|=\s*"[^"]*"|=\s*'[^']*'|=)*>?`,
  // @@ Resume tags after props holding markup (like `title={<b />}`), probably with a JSX parser
  jsx: String.raw`<!--|<([a-zA-Z][^\s/>]*)(?:[^<>=]+|<(?![a-zA-Z])|${jsxExpressionSource}|=\s*"[^"]*"|=\s*'[^']*'|=)*>?`,
};
const endTagSources = {
  html: String.raw`<\/([a-zA-Z][^\s/>]*)[^>]*>?`,
  jsx: String.raw`<\/([a-zA-Z][^\s/>]*)[^<>]*>?`,
};

// End tags only matter within SVG and MathML, so elsewhere they’re left out
const tokenRegexes = {
  html: new RegExp(startTagSources.html, 'g'),
  jsx: new RegExp(startTagSources.jsx, 'g'),
};
const foreignTokenRegexes = {
  html: new RegExp(`${startTagSources.html}|${endTagSources.html}`, 'g'),
  jsx: new RegExp(`${startTagSources.jsx}|${endTagSources.jsx}`, 'g'),
};

// Within tags, quoted values to skip (to the tag’s end if unterminated, as
// where code ends a tag) and obsolete attribute names preceded by whitespace
const tagAttributeSource = String.raw`=\s*"[^"]*(?:"|$)|=\s*'[^']*(?:'|$)|\s(${obsoleteAttributes.join('|')})(?=[\s/>=]|$)`;
const tagAttributeRegexes = {
  html: new RegExp(tagAttributeSource, 'gi'),
  jsx: new RegExp(`${jsxExpressionSource}|${tagAttributeSource}`, 'gi'),
};

// Elements whose content needs care: text (in `textarea` and `title`) and
// foreign content (SVG and MathML, which have `image`, `align`, and the like
// of their own) isn’t checked, though HTML in SVG’s `foreignObject` is; code
// is checked but, as its markup may be strings, changes nothing about what is
/** @type {Map<string, 'text' | 'foreign' | 'foreignObject' | 'code'>} */
const elementKinds = new Map([
  ['textarea', 'text'],
  ['title', 'text'],
  ['svg', 'foreign'],
  ['math', 'foreign'],
  ['foreignObject', 'foreignObject'],
  ['foreignobject', 'foreignObject'],
  ['script', 'code'],
  ['style', 'code'],
]);

const closerRegexes = {
  '!--': compile('-->'),
  textarea: compile(String.raw`<\/textarea\s*>`),
  title: compile(String.raw`<\/title\s*>`),
  script: compile(String.raw`<\/script\s*>`),
  style: compile(String.raw`<\/style\s*>`),
};

/**
 * @typedef {{ jsx?: boolean }} Options
 * @typedef {'html' | 'jsx'} Mode
 * @typedef {(kind: 'element' | 'attribute', name: string, offset: number) => (boolean | undefined)} OnFound
 */

/**
 * Call `onFound` with the kind, lowercase name, and offset of every obsolete
 * element and attribute. Stops early when `onFound` returns false. Elements
 * that are never closed are checked, as in code, a start tag may just be a
 * string.
 *
 * Given `paired`, reports nothing but adds the offset of every SVG and MathML
 * start tag that gets closed, scanning from `from` with code ending at
 * `codeEndFrom` until all are closed, and returns where it stopped.
 *
 * @param {string} html
 * @param {Mode} mode
 * @param {OnFound} onFound
 * @param {number} [from]
 * @param {number} [codeEndFrom]
 * @param {Set<number> | null} [paired]
 * @returns {number | undefined}
 */
function scanMarkup(html, mode, onFound, from = 0, codeEndFrom = -1, paired = null) {
  const tokenRegex = new RegExp(tokenRegexes[mode]);
  tokenRegex.lastIndex = from;
  const foreignTokenRegex = new RegExp(foreignTokenRegexes[mode]);
  // One copy per scan rather than one per tag
  const attributeRegex = new RegExp(tagAttributeRegexes[mode]);
  // Open SVG, MathML, and `foreignObject` elements, innermost last
  /** @type {string[]} */
  const open = [];
  // Where each of them starts
  /** @type {number[]} */
  const openAt = [];
  // Without a prototype, so end tags like `</constructor>` find nothing
  /** @type {Record<string, number>} */
  const openCounts = Object.assign(Object.create(null), { svg: 0, math: 0, foreignObject: 0 });
  // Names without closers further on
  /** @type {Set<string>} */
  const unclosed = new Set();
  // SVG and MathML start tags that get closed, as far as checked
  /** @type {Set<number>} */
  const closed = new Set();
  let closedUntil = 0;
  // Where the current `script` or `style` content ends
  let codeEnd = codeEndFrom;
  let scanRegex = tokenRegex;
  let m;
  while ((m = scanRegex.exec(html)) !== null) {
    const inCode = m.index < codeEnd;
    let tag = m[0];
    // Tags in code end where the code does
    if (inCode && scanRegex.lastIndex > codeEnd) {
      tag = html.slice(m.index, codeEnd);
      scanRegex.lastIndex = codeEnd;
    }
    const position = scanRegex.lastIndex;
    if (m[2] !== undefined) {
      // Incomplete end tags, as at the end of the document, close nothing
      if (inCode || !tag.endsWith('>')) continue;
      const endName = mode === 'html' ? m[2].toLowerCase() : m[2];
      const openName = endName === 'foreignobject' ? 'foreignObject' : endName;
      // Only names that are open are searched for, so other end tags cost nothing
      if (!openCounts[openName]) continue;
      const at = open.lastIndexOf(openName);
      if (at !== -1) {
        for (let j = at; j < open.length; j++) {
          openCounts[open[j]]--;
          paired?.add(openAt[j]);
        }
        open.length = at;
        openAt.length = at;
        if (paired !== null && at === 0) return position;
        scanRegex = resumeAt(open.length === 0 ? tokenRegex : foreignTokenRegex, position);
      }
      continue;
    }
    let name = '!--';
    let kind;
    if (m[1] !== undefined) {
      // In JSX, capitalized names (like `Image` or `Title`) are components
      if (mode === 'jsx' && m[1][0] < 'a') continue;
      name = mode === 'html' ? m[1].toLowerCase() : m[1];
      // Not `open[open.length - 1]`, which, reading past an empty array, is slow
      const top = open.length === 0 ? undefined : open[open.length - 1];
      if (paired === null && (top === undefined || top === 'foreignObject')) {
        if (obsoleteElementSet.has(name) && onFound('element', name, m.index) === false) return;
        if (!scanTag(tag, m.index, attributeRegex, onFound)) return;
      }
      kind = elementKinds.get(name);
      if (kind === undefined || inCode || !tag.endsWith('>') || tag.endsWith('/>')) continue;
      if (kind === 'foreign') {
        // Only start tags that end tags close open foreign content
        if (paired === null && m.index >= closedUntil) {
          closedUntil = /** @type {number} */ (scanMarkup(html, mode, onFound, m.index, codeEnd, closed));
        }
        if (paired !== null || closed.has(m.index)) {
          open.push(name);
          openAt.push(m.index);
          openCounts[name]++;
          scanRegex = resumeAt(foreignTokenRegex, position);
        }
        continue;
      }
      if (kind === 'foreignObject') {
        // In HTML, names are lowercase by now; in JSX, only `foreignObject` is one
        if (top === 'svg' && (mode === 'html' || name === 'foreignObject')) {
          open.push(kind);
          openAt.push(m.index);
          openCounts[kind]++;
          scanRegex = resumeAt(foreignTokenRegex, position);
        }
        continue;
      }
    } else if (inCode) {
      continue;
    }
    const closer = findCloser(html, mode, name, position, unclosed);
    if (closer === null) continue;
    if (kind === 'code') codeEnd = closer.index;
    // Comments and text are skipped whole
    else scanRegex = resumeAt(open.length === 0 ? tokenRegex : foreignTokenRegex, closer.lastIndex);
  }
  return html.length;
}

/**
 * Return `regex`, set to continue at `position`.
 *
 * @param {RegExp} regex
 * @param {number} position
 * @returns {RegExp}
 */
function resumeAt(regex, position) {
  regex.lastIndex = position;
  return regex;
}

/**
 * Return the next closer of `name` from `from`, or null if there is none,
 * which is remembered, so the rest of the document isn’t searched again.
 *
 * @param {string} html
 * @param {Mode} mode
 * @param {string} name
 * @param {number} from
 * @param {Set<string>} unclosed
 * @returns {{ index: number, lastIndex: number } | null}
 */
function findCloser(html, mode, name, from, unclosed) {
  if (unclosed.has(name)) return null;
  const closerRegex = closerRegexes[/** @type {keyof typeof closerRegexes} */ (name)][mode];
  closerRegex.lastIndex = from;
  const closer = closerRegex.exec(html);
  if (closer === null) {
    unclosed.add(name);
    return null;
  }
  return { index: closer.index, lastIndex: closerRegex.lastIndex };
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