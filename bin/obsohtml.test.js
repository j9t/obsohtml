import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert';
import { stripVTControlCharacters } from 'node:util';
import { checkMarkup, locateMarkup, obsoleteElements, obsoleteAttributes } from '../src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const scriptPath = path.join(__dirname, 'obsohtml.js');

function run(args, options = {}) {
  const result = spawnSync('node', [scriptPath, ...args], { encoding: 'utf-8', ...options });
  return {
    stdout: stripVTControlCharacters(result.stdout),
    stderr: stripVTControlCharacters(result.stderr),
    status: result.status,
  };
}

describe('ObsoHTML', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'obsohtml-'));
  const tempFile = path.join(tempDir, 'test.html');
  const tempFileWithAttributes = path.join(tempDir, 'test_with_attributes.html');
  const tempFileWithMidTagAttribute = path.join(tempDir, 'test_mid_tag_attribute.html');
  const tempFileWithMinimizedAttributes = path.join(tempDir, 'test_with_minimized_attributes.html');
  const tempTwigFile = path.join(tempDir, 'test.twig');
  const tempJsxFile = path.join(tempDir, 'test.jsx');
  const tempTsxFile = path.join(tempDir, 'test.tsx');
  const tempComponentsFile = path.join(tempDir, 'components.tsx');
  const tempScriptFile = path.join(tempDir, 'script.js');

  before(() => {
    fs.writeFileSync(tempFile, '<!DOCTYPE html><html><title>Test</title><body><center>Test</center></body></html>');
    fs.writeFileSync(tempFileWithAttributes, '<!DOCTYPE html><html><title>Test</title><body><img src=test.jpg alt=Test align=left></body></html>');
    fs.writeFileSync(tempFileWithMidTagAttribute, '<!DOCTYPE html><html><title>Test</title><body><img align=left src=test.jpg></body></html>');
    fs.writeFileSync(tempFileWithMinimizedAttributes, '<!DOCTYPE html><html><title>Test</title><hr noshade><table><tr><th class=nowrap></table>');
    fs.writeFileSync(tempTwigFile, '<!DOCTYPE html><html><title>Test</title><isindex>');
    fs.writeFileSync(tempJsxFile, 'export default () => <center>Hello</center>;');
    fs.writeFileSync(tempTsxFile, 'export default (): JSX.Element => <marquee>Hello</marquee>;');
    fs.writeFileSync(tempComponentsFile, 'const ref = useRef<Element | null>(null);\nexport default () => <Center><Image src={src} align="left" /></Center>;');
    fs.writeFileSync(tempScriptFile, 'if (a < b) {\n  const border = 1;\n}');
  });

  after(() => {
    fs.unlinkSync(tempFile);
    fs.unlinkSync(tempFileWithAttributes);
    fs.unlinkSync(tempFileWithMidTagAttribute);
    fs.unlinkSync(tempFileWithMinimizedAttributes);
    fs.unlinkSync(tempTwigFile);
    fs.unlinkSync(tempJsxFile);
    fs.unlinkSync(tempTsxFile);
    fs.unlinkSync(tempComponentsFile);
    fs.unlinkSync(tempScriptFile);
    fs.rmdirSync(tempDir);
  });

  test('Detects obsolete elements', () => {
    const { stdout } = run([tempDir]);
    assert.ok(stdout.includes("Found obsolete element 'center'"));
  });

  test('Reports the line and column of each finding', () => {
    const { stdout } = run([tempFileWithAttributes]);
    assert.ok(stdout.includes(`Found obsolete attribute 'align' in ${tempFileWithAttributes}:1:74`));
  });

  test('Detects obsolete attributes', () => {
    const { stdout } = run([tempDir]);
    assert.ok(stdout.includes("Found obsolete attribute 'align'"));
  });

  test('Detects obsolete elements and attributes using absolute path', () => {
    const { stdout } = run([path.resolve(tempDir)]);
    assert.ok(stdout.includes("Found obsolete element 'center'"));
    assert.ok(stdout.includes("Found obsolete attribute 'align'"));
  });

  test('Detects obsolete elements and attributes using relative path', () => {
    // Relative to the temp directory’s parent, as Windows may keep temp on another drive
    const { stdout } = run([path.basename(tempDir)], { cwd: path.dirname(tempDir) });
    assert.ok(stdout.includes("Found obsolete element 'center'"));
    assert.ok(stdout.includes("Found obsolete attribute 'align'"));
  });

  test('Detects obsolete minimized attributes', () => {
    const { stdout } = run([tempDir]);
    assert.ok(stdout.includes("Found obsolete attribute 'noshade'"));
    assert.ok(!stdout.includes("Found obsolete attribute 'nowrap'"));
  });

  test('Detects obsolete elements in Twig file', () => {
    const { stdout } = run([tempDir]);
    assert.ok(stdout.includes("Found obsolete element 'isindex'"));
  });

  test('Detects obsolete attribute when it is not the last attribute in a tag', () => {
    const { stdout } = run([tempFileWithMidTagAttribute]);
    assert.ok(stdout.includes("Found obsolete attribute 'align'"));
  });

  test('Detects obsolete elements in JSX file', () => {
    const { stdout } = run([tempJsxFile]);
    assert.ok(stdout.includes("Found obsolete element 'center'"));
  });

  test('Detects obsolete elements in TSX file', () => {
    const { stdout } = run([tempTsxFile]);
    assert.ok(stdout.includes("Found obsolete element 'marquee'"));
  });

  test('Does not report components or type arguments in JSX and TSX files', () => {
    const { stdout, status } = run([tempComponentsFile]);
    assert.strictEqual(stdout, '');
    assert.strictEqual(status, 0);
  });

  test('Does not report comparisons in JavaScript files', () => {
    const { stdout, status } = run([tempScriptFile]);
    assert.strictEqual(stdout, '');
    assert.strictEqual(status, 0);
  });

  test('Exits with code 1 when obsolete HTML is found', () => {
    const { status } = run([tempDir]);
    assert.strictEqual(status, 1);
  });

  test('Exits with code 0 when no obsolete HTML is found', () => {
    const cleanFile = path.join(tempDir, 'clean.html');
    fs.writeFileSync(cleanFile, '<!DOCTYPE html><html><title>Clean</title><body><p>No issues here.</p></body></html>');
    try {
      const { status } = run([cleanFile]);
      assert.strictEqual(status, 0);
    } finally {
      fs.unlinkSync(cleanFile);
    }
  });

  test('Fails on a target that does not exist', () => {
    const { stderr, status } = run([path.join(tempDir, 'nonexistent')]);
    assert.ok(stderr.includes('No such file or directory'));
    assert.strictEqual(status, 1);
  });

  // `lstat()` reports a path below an existing file as ENOTDIR, not ENOENT
  test('Fails on a target whose parent is a file', () => {
    const { stderr, status } = run([path.join(tempFile, 'nested')]);
    assert.ok(stderr.includes('No such file or directory'));
    assert.ok(!stderr.includes('ENOTDIR'), 'Should not surface a raw stack trace');
    assert.strictEqual(status, 1);
  });

  test('Checks the working directory when no path is given', () => {
    const { stdout } = run([], { cwd: tempDir });
    assert.ok(stdout.includes("Found obsolete element 'center'"));
    assert.ok(stdout.includes("Found obsolete attribute 'align'"));
  });

  test('Rejects the removed `--folder` option', () => {
    const { stderr, status } = run(['--folder', tempDir]);
    assert.ok(stderr.includes('Unknown option'));
    assert.strictEqual(status, 1);
  });

  test('Rejects more than one path', () => {
    const { stderr, status } = run([tempDir, tempFile]);
    assert.ok(stderr.includes('Too many arguments'));
    assert.strictEqual(status, 1);
  });
});

describe('`obsoleteElements`', () => {
  test('Is a non-empty array of strings', () => {
    assert.ok(Array.isArray(obsoleteElements));
    assert.ok(obsoleteElements.length > 0);
    assert.ok(obsoleteElements.every(e => typeof e === 'string'));
  });
});

describe('`obsoleteAttributes`', () => {
  test('Is a non-empty array of strings', () => {
    assert.ok(Array.isArray(obsoleteAttributes));
    assert.ok(obsoleteAttributes.length > 0);
    assert.ok(obsoleteAttributes.every(a => typeof a === 'string'));
  });
});

describe('`checkMarkup`', () => {
  test('Returns empty arrays for clean HTML', () => {
    const result = checkMarkup('<p>Hello <strong>world</strong></p>');
    assert.deepEqual(result, { elements: [], attributes: [] });
  });

  test('Returns empty arrays for an empty string', () => {
    const result = checkMarkup('');
    assert.deepEqual(result, { elements: [], attributes: [] });
  });

  test('Throws a TypeError for non-string input', () => {
    assert.throws(() => checkMarkup(null), TypeError);
    assert.throws(() => checkMarkup(42), TypeError);
  });

  test('Detects an obsolete element', () => {
    const { elements, attributes } = checkMarkup('<center>Hello</center>');
    assert.ok(elements.includes('center'));
    assert.deepEqual(attributes, []);
  });

  test('Detects an obsolete attribute', () => {
    const { elements, attributes } = checkMarkup('<img src="x.jpg" align="left">');
    assert.deepEqual(elements, []);
    assert.ok(attributes.includes('align'));
  });

  test('Detects multiple obsolete elements in one string', () => {
    const { elements } = checkMarkup('<marquee><blink>Hello</blink></marquee>');
    assert.ok(elements.includes('marquee'));
    assert.ok(elements.includes('blink'));
  });

  test('Detects multiple obsolete attributes in one string', () => {
    const { attributes } = checkMarkup('<table border="1" bgcolor="#fff"><tr valign="top"></tr></table>');
    assert.ok(attributes.includes('border'));
    assert.ok(attributes.includes('bgcolor'));
    assert.ok(attributes.includes('valign'));
  });

  test('Detects both obsolete elements and attributes in one string', () => {
    const { elements, attributes } = checkMarkup('<center><img align="left"></center>');
    assert.ok(elements.includes('center'));
    assert.ok(attributes.includes('align'));
  });

  test('Detects an obsolete attribute after an unquoted value containing an apostrophe', () => {
    assert.deepEqual(checkMarkup('<img alt=Don\'t align=left>').attributes, ['align']);
  });

  test('Does not detect custom elements starting with an obsolete element name', () => {
    for (const html of ['<font-awesome-icon>', '<image-gallery>', '<content-card>', '<big-button>', '<tt-tooltip>', '<frame-box></frame-box>']) {
      assert.deepEqual(checkMarkup(html).elements, [], `Expected no elements for: ${html}`);
    }
  });

  test('Does not detect attributes starting with an obsolete attribute name', () => {
    for (const html of ['<div align-content=center>', '<my-el border-style=x>', '<td nowrap-x>']) {
      assert.deepEqual(checkMarkup(html).attributes, [], `Expected no attributes for: ${html}`);
    }
  });

  test('Detects obsolete elements and attributes followed by any name terminator', () => {
    for (const html of ['<center>', '<center/>', '<center\n>', '<center', '<img align>', '<img align/>', '<img align=left>', '<img\talign\n=left>', '<td nowrap']) {
      const { elements, attributes } = checkMarkup(html);
      assert.equal(elements.length + attributes.length, 1, `Expected one finding for: ${JSON.stringify(html)}`);
    }
  });

  test('Returns names in configured-list order', () => {
    const { elements, attributes } = checkMarkup('<tt><center><img valign=top align=left>');
    assert.deepEqual(elements, ['center', 'tt']);
    assert.deepEqual(attributes, ['align', 'valign']);
  });

  test('Returns the same result on repeated calls', () => {
    const html = '<p>Text</p><center><img align=left>';
    assert.deepEqual(checkMarkup(html), checkMarkup(html));
    assert.deepEqual(checkMarkup(html), { elements: ['center'], attributes: ['align'] });
  });

  test('Detects obsolete elements case-insensitively', () => {
    const { elements } = checkMarkup('<CENTER>Hello</CENTER>');
    assert.ok(elements.includes('center'));
  });

  test('Does not detect partial tag name matches', () => {
    const { elements } = checkMarkup('<centers>Hello</centers>');
    assert.deepEqual(elements, []);
  });

  test('Tells apart elements whose names share a prefix', () => {
    assert.deepEqual(checkMarkup('<frameset><frame>').elements, ['frame', 'frameset']);
    assert.deepEqual(checkMarkup('<frameset>').elements, ['frameset']);
    assert.deepEqual(checkMarkup('<noframes><nobr>').elements, ['nobr', 'noframes']);
  });

  test('Detects every element and attribute in a document with all obsolete attributes', () => {
    const html = `<img ${obsoleteAttributes.join(' ')}>${obsoleteElements.map(element => `<${element}>`).join('')}<img align>`;
    assert.deepEqual(checkMarkup(html), { elements: [...obsoleteElements], attributes: [...obsoleteAttributes] });
  });

  test('Does not flag an obsolete attribute name appearing inside a quoted attribute value', () => {
    // “scrolling” inside `content="…"`, “background” inside `content="…"`, and
    // “border” inside `alt="…"` are all text—not actual HTML attributes
    const cases = [
      '<meta property="og:title" content="Infinite scrolling on the web">',
      '<meta content="Busyness and Background Noise on Websites">',
      '<img alt="A graphic indicating a border between regions.">',
      "<img alt='A graphic indicating a border between regions.'>",
    ];
    for (const html of cases) {
      const { attributes } = checkMarkup(html);
      assert.deepEqual(attributes, [], `Expected no attributes for: ${html}`);
    }
  });
});

describe('`checkMarkup` on text and code', () => {
  test('Does not detect `<` followed by anything but a letter as a tag', () => {
    for (const html of ['if (a < b) {\n  const border = 1;\n}', '<p>If a < b, align them.</p>', 'if (x < center && y)', '< font>']) {
      assert.deepEqual(checkMarkup(html), { elements: [], attributes: [] }, `Expected no findings for: ${JSON.stringify(html)}`);
    }
  });

  test('Ignores obsolete markup in comments', () => {
    assert.deepEqual(checkMarkup('<!-- <center><img align=left></center> -->'), { elements: [], attributes: [] });
    assert.deepEqual(checkMarkup('<!-- old --><center>'), { elements: ['center'], attributes: [] });
  });

  test('Ignores the text of `textarea` and `title`', () => {
    assert.deepEqual(checkMarkup('<textarea rows=3><font>A</font></textarea><TITLE><center align=x></TITLE>'), { elements: [], attributes: [] });
    assert.deepEqual(checkMarkup('<title>A</title><font>'), { elements: ['font'], attributes: [] });
  });

  test('Ignores SVG and MathML, which define elements and attributes of the same names', () => {
    assert.deepEqual(checkMarkup('<svg viewBox="0 0 1 1"><image href=a.png /></svg><math><mtable align=top></mtable></math>'), { elements: [], attributes: [] });
    assert.deepEqual(checkMarkup('<svg></svg><img align=left>'), { elements: [], attributes: ['align'] });
  });

  test('Checks markup after self-closing regions', () => {
    assert.deepEqual(checkMarkup('<svg /><textarea/><center>'), { elements: ['center'], attributes: [] });
  });

  test('Checks markup after regions that are never closed', () => {
    for (const html of ['<!-- <center>', '<title><center>', 'const open = \'<svg>\';\nreturn <center>;', '<svg><center></svg', '<math><center></math']) {
      assert.deepEqual(checkMarkup(html).elements, ['center'], `Expected 'center' for: ${JSON.stringify(html)}`);
    }
  });

  test('Ignores comment and region markers in quoted values', () => {
    assert.deepEqual(checkMarkup('<img alt="<!--"><center><p title="-->">'), { elements: ['center'], attributes: [] });
    assert.deepEqual(checkMarkup("<img alt='<svg>'><font><p title='</svg>'>"), { elements: ['font'], attributes: [] });
  });

  test('Ignores comment and region markers in scripts and styles', () => {
    assert.deepEqual(checkMarkup('<script>s = "<!--";</script><center><script>t = "-->";</script>'), { elements: ['center'], attributes: [] });
    assert.deepEqual(checkMarkup('<style>p::after { content: "<title>"; }</style><font><style>/* </title> */</style>'), { elements: ['font'], attributes: [] });
  });

  test('Checks HTML in SVG’s `foreignObject`', () => {
    for (const jsx of [false, true]) {
      const html = '<svg><image/><foreignObject width="1"><center><img align=left></foreignObject><image/><foreignObject/><image/></svg>';
      assert.deepEqual(checkMarkup(html, { jsx }), { elements: ['center'], attributes: ['align'] }, `Expected findings with \`jsx\` ${jsx}`);
    }
  });

  test('Checks HTML in SVG’s `desc` and `title` and in MathML’s text elements', () => {
    for (const jsx of [false, true]) {
      for (const html of ['<svg><desc><center></desc><image/></svg>', '<svg><title><center></title><image/></svg>', '<math><mtext><center></mtext><image/></math>', '<math><mi><center></mi><mo>+</mo><image/></math>', '<svg><desc><desc></desc><center></desc><image/></svg>']) {
        assert.deepEqual(checkMarkup(html, { jsx }).elements, ['center'], `Expected only 'center' for ${html} with \`jsx\` ${jsx}`);
      }
    }
    assert.deepEqual(checkMarkup('<svg><desc><title><font></title><center></desc><image/></svg>').elements, ['center']);
  });

  test('Ends SVG and `foreignObject` at their end tags only', () => {
    const cases = [
      '<svg><foreignObject><p title="</foreignObject>"><center></foreignObject></svg>',
      '<svg><rect title="</svg>" desc="<!--"/><image/></svg><center><!-- -->',
      '<svg><foreignObject><!-- </foreignObject> --><center></foreignObject></svg>',
      '<svg><svg></svg><image/></svg><center>',
    ];
    for (const html of cases) {
      assert.deepEqual(checkMarkup(html).elements, ['center'], `Expected only 'center' for: ${html}`);
    }
  });

  test('Ends tags in scripts and styles at their end tags', () => {
    assert.deepEqual(checkMarkup("<script>x = a<b c='</script><center>'</script>"), { elements: ['center'], attributes: [] });
    assert.deepEqual(checkMarkup('<style>a<b c="</style><img align=left>"</style>'), { elements: [], attributes: ['align'] });
    assert.deepEqual(checkMarkup('<script>s = `<p title=" align\n`;</script><center>'), { elements: ['center'], attributes: [] });
  });

  test('Checks markup after SVG and MathML without end tags of their own', () => {
    for (const html of ['<svg><svg></svg><center>', '<svg><rect title="</svg>"/><center>', '<math><svg></svg><center>']) {
      assert.deepEqual(checkMarkup(html).elements, ['center'], `Expected only 'center' for: ${html}`);
    }
  });

  test('Detects elements in JSX props with `jsx`', () => {
    assert.deepEqual(checkMarkup('<Box icon={<center />} />', { jsx: true }).elements, ['center']);
    assert.deepEqual(checkMarkup('<div align="left" title={<font />}>', { jsx: true }), { elements: ['font'], attributes: ['align'] });
    assert.deepEqual(checkMarkup('<Box label="<center>" />', { jsx: true }).elements, []);
  });

  test('Checks markup after comment and text openers in strings with `jsx`', () => {
    for (const html of ['<div title={"<title>"} />\n<center />\n<title>A</title>', 'const s = "<!--";\nreturn <center />;\n// -->']) {
      assert.deepEqual(checkMarkup(html, { jsx: true }).elements, ['center'], `Expected 'center' for: ${JSON.stringify(html)}`);
    }
  });

  test('Stays linear on many unclosed or nested region openers', () => {
    const n = 50000;
    const nested = '<svg><foreignObject>'.repeat(n);
    for (const html of ['<svg '.repeat(n), '<title '.repeat(n), '<textarea x=" '.repeat(n), '<!--<script '.repeat(n), `<svg>${'<foreignObject '.repeat(n)}</svg>`, `${nested}${'</foreignObject></svg>'.repeat(n)}`, `${nested}${'</p>'.repeat(n)}</svg>`]) {
      for (const jsx of [false, true]) {
        const start = performance.now();
        checkMarkup(html, { jsx });
        locateMarkup(html, { jsx });
        const ms = performance.now() - start;
        assert.ok(ms < 1000, `Took ${Math.round(ms)} ms for ${html.slice(0, 20)} with \`jsx\` ${jsx}`);
      }
    }
  });

  test('Ignores capitalized components and their props with `jsx`', () => {
    for (const html of ['<Image src={src} />', '<Center>A</Center>', 'useRef<Element | null>(null)', '<Box align="center" />', '<Ui.Font border={0} />']) {
      assert.deepEqual(checkMarkup(html, { jsx: true }), { elements: [], attributes: [] }, `Expected no findings for: ${html}`);
    }
  });

  test('Detects lowercase elements and attributes with `jsx`', () => {
    assert.deepEqual(checkMarkup('<Box><center><td align="left" /></center></Box>', { jsx: true }), { elements: ['center'], attributes: ['align'] });
  });

  test('Detects capitalized elements without `jsx`', () => {
    assert.deepEqual(checkMarkup('<Center><Img Align=left>'), { elements: ['center'], attributes: ['align'] });
  });
});

describe('`locateMarkup`', () => {
  test('Returns empty arrays for clean HTML', () => {
    assert.deepEqual(locateMarkup('<p>Hello <strong>world</strong></p>'), { elements: [], attributes: [] });
  });

  test('Throws a TypeError for non-string input', () => {
    assert.throws(() => locateMarkup(null), TypeError);
    assert.throws(() => locateMarkup(42), TypeError);
  });

  test('Returns line and column of an obsolete element', () => {
    const { elements } = locateMarkup('<p>\n  <center>Hello</center>');
    assert.deepEqual(elements, [{ name: 'center', line: 2, col: 3 }]);
  });

  test('Returns line and column of an obsolete attribute name', () => {
    const { attributes } = locateMarkup('<p>\n<img src="x.jpg"\n     align="left">');
    assert.deepEqual(attributes, [{ name: 'align', line: 3, col: 6 }]);
  });

  test('Returns every occurrence', () => {
    const { elements, attributes } = locateMarkup('<font>A</font>\n<font>B</font>\n<td nowrap><td nowrap>');
    assert.deepEqual(elements, [
      { name: 'font', line: 1, col: 1 },
      { name: 'font', line: 2, col: 1 },
    ]);
    assert.deepEqual(attributes, [
      { name: 'nowrap', line: 3, col: 5 },
      { name: 'nowrap', line: 3, col: 16 },
    ]);
  });

  test('Returns attributes after an unquoted value containing a quote', () => {
    const { attributes } = locateMarkup('<img alt=Don\'t align=left>\n<img alt=5"x border=0>');
    assert.deepEqual(attributes, [
      { name: 'align', line: 1, col: 16 },
      { name: 'border', line: 2, col: 14 },
    ]);
  });

  test('Reads past `>` inside quoted values', () => {
    const { attributes } = locateMarkup('<img alt="a>b" align=left>\n<img alt = \'>\' title=x=y border=0>');
    assert.deepEqual(attributes, [
      { name: 'align', line: 1, col: 16 },
      { name: 'border', line: 2, col: 26 },
    ]);
  });

  test('Skips quoted values with whitespace around `=`', () => {
    const { attributes } = locateMarkup('<img alt = "A border" border=0>');
    assert.deepEqual(attributes, [{ name: 'border', line: 1, col: 23 }]);
  });

  test('Returns repeated attributes within one tag', () => {
    const { attributes } = locateMarkup('<img align=left align=right>');
    assert.deepEqual(attributes, [
      { name: 'align', line: 1, col: 6 },
      { name: 'align', line: 1, col: 17 },
    ]);
  });

  test('Tells apart elements whose names share a prefix', () => {
    assert.deepEqual(locateMarkup('<frameset>\n<frame>').elements, [
      { name: 'frameset', line: 1, col: 1 },
      { name: 'frame', line: 2, col: 1 },
    ]);
  });

  test('Sorts occurrences by position', () => {
    const { elements } = locateMarkup('<tt>A</tt><center>B</center><tt>C</tt>');
    assert.deepEqual(elements.map(e => e.name), ['tt', 'center', 'tt']);
  });

  test('Returns names in lowercase', () => {
    const { elements, attributes } = locateMarkup('<CENTER ALIGN=left>');
    assert.deepEqual(elements, [{ name: 'center', line: 1, col: 1 }]);
    assert.deepEqual(attributes, [{ name: 'align', line: 1, col: 9 }]);
  });

  test('Does not flag an obsolete attribute name appearing inside a quoted attribute value', () => {
    assert.deepEqual(locateMarkup('<img alt="A border between regions." border=0>').attributes, [{ name: 'border', line: 1, col: 38 }]);
  });

  test('Returns positions after ignored regions', () => {
    const { elements } = locateMarkup('<!-- <font>\n--><svg><image/></svg>\n  <font>');
    assert.deepEqual(elements, [{ name: 'font', line: 3, col: 3 }]);
  });

  test('Accepts `jsx`', () => {
    assert.deepEqual(locateMarkup('<Center>\n<center>', { jsx: true }).elements, [{ name: 'center', line: 2, col: 1 }]);
  });

  test('Is unaffected by earlier `checkMarkup` calls', () => {
    const html = '<center><img align=left></center>\n<center><img align=right>';
    checkMarkup(html);
    const { elements, attributes } = locateMarkup(html);
    assert.strictEqual(elements.length, 2);
    assert.strictEqual(attributes.length, 2);
  });

  test('Agrees with `checkMarkup`', () => {
    const html = '<marquee bgcolor=red><img align=left><font>A</font></marquee><center>';
    const { elements, attributes } = locateMarkup(html);
    const result = checkMarkup(html);
    assert.deepEqual([...new Set(elements.map(e => e.name))].sort(), [...result.elements].sort());
    assert.deepEqual([...new Set(attributes.map(a => a.name))].sort(), [...result.attributes].sort());
  });
});