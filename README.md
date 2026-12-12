# ObsoHTML, the Obsolete HTML Checker

[![npm version](https://img.shields.io/npm/v/obsohtml.svg)](https://www.npmjs.com/package/obsohtml) [![Test status](https://github.com/j9t/obsohtml/workflows/Tests/badge.svg)](https://github.com/j9t/obsohtml/actions) [![Socket](https://badge.socket.dev/npm/package/obsohtml)](https://socket.dev/npm/package/obsohtml) <!-- [![GitHub Sponsors](https://badgen.net/static/Support/Open%20Source/cyan)](https://github.com/sponsors/j9t) --> [![Releases limited in December—consider supporting the maintainer](https://badgen.net/static/Releases%20limited%20in%20December/Maintainer%20is%20underfunded/red)](https://github.com/sponsors/j9t)

ObsoHTML is a Node.js tool designed to scan HTML, PHP, Nunjucks, Twig, JavaScript, and TypeScript files for obsolete and proprietary HTML elements and attributes. It helps you identify and update deprecated HTML code to be sure to use web standards.

ObsoHTML has inherent [limitations](#limitations) and may not find all obsolete elements and attributes. If you run into a problem, please [file an issue](https://github.com/j9t/obsohtml/issues).

## Usage

### 1. CLI

#### Installation

Consider using ObsoHTML via npx:

```shell
npx obsohtml
```

#### Execution

ObsoHTML accepts a folder or file path as an argument. The path can be either absolute or relative; when it’s omitted, ObsoHTML checks the current directory.

ObsoHTML can be run in “verbose” mode by appending `-v` or `--verbose` to the command. This will show information about files and directories that were skipped.

##### Example Commands

Check the current directory:

```shell
npx obsohtml
```

Specify a folder using an absolute path:

```shell
npx obsohtml /path/to/folder
```

Specify a folder using a relative path:

```shell
npx obsohtml ../path/to/folder
```

Specify a single file:

```shell
npx obsohtml src/index.html
```

### 2. Programmatic Use

Install ObsoHTML in your project, e.g., via `npm i -D obsohtml`, then import and use what you need:

```js
import { checkMarkup, locateMarkup, obsoleteElements, obsoleteAttributes } from 'obsohtml';

const { elements, attributes } = checkMarkup('<center>Hello</center>');
// elements: ['center']
// attributes: []

const located = locateMarkup('<center>\n<img align=left></center>');
// elements: [{ name: 'center', line: 1, col: 1 }]
// attributes: [{ name: 'align', line: 2, col: 6 }]
```

#### `checkMarkup(html, options)`

Checks an HTML string for obsolete and proprietary elements and attributes.

* **Parameters:**
  * `html` (string)—the HTML content to check
  * `options` (object, optional):
    * `jsx` (boolean, default `false`)—reads `html` as JSX: tag names are case-sensitive, and capitalized tags (like `<Image>`) are components, which aren’t checked; the CLI uses this for JavaScript and TypeScript files
* **Returns:** `{ elements: string[], attributes: string[] }`—arrays of found obsolete element and attribute names

#### `locateMarkup(html, options)`

Locates every obsolete and proprietary element and attribute in an HTML string.

* **Parameters:** `html` and `options`, like `checkMarkup()`
* **Returns:** `{ elements: Occurrence[], attributes: Occurrence[] }`—every occurrence as `{ name, line, col }`, sorted by position (lines and columns start at 1; for elements, the column points to `<`, for attributes to the attribute name)

#### `obsoleteElements`

Array of obsolete or proprietary HTML element names checked by ObsoHTML.

#### `obsoleteAttributes`

Array of obsolete or proprietary HTML attribute names checked by ObsoHTML.

## Output

The script will output messages to the console indicating any obsolete elements or attributes found in the scanned files, one per occurrence, along with where they were detected (`path:line:col`).

The script exits with code `1` if any obsolete HTML is found, and `0` if none is found, making it suitable for use in CI pipelines.

## Limitations

ObsoHTML scans markup with regular expressions rather than parsing it, as most of the files it checks—templates, JavaScript, TypeScript—aren’t pure HTML. It follows HTML where that’s cheap:

* Only `<` followed by a letter starts a tag, so code and text like `a < b` aren’t mistaken for markup.
* Comments, the text of `textarea` and `title`, and SVG and MathML—which have elements and attributes like `image` and `align` of their own—aren’t checked (except for HTML in SVG’s `foreignObject`).
* Quoted attribute values are values, so code like `<img alt="<center>">` reports nothing, and comment-like text in them (like `title="<!--"`) doesn’t hide what follows.

Some cases remain:

* Template syntax isn’t understood, so `<p {{ border }}>` reports `border`, and attributes written by template code (like `<td <?= $align ?>>`) aren’t found.
* Markup in strings is checked on purpose, as it may end up in a page (like `innerHTML = '<center>'`), but markup that is put together from parts isn’t found.
* JavaScript and TypeScript files are read as JSX, so capitalized HTML in strings (like `'<CENTER>'`) isn’t found.
* An attribute directly following a quoted value without whitespace (like `<td class="x"align=left>`) isn’t found.
* Nested SVG ends the skipped region at the first `</svg>`; and comments, `textarea`, `title`, `svg`, and `math` that are never closed are checked as usual.

## Background

This started as an experiment, in which I used AI to produce this little HTML quality helper, its tests, and its documentation. While it’s pretty straightforward, I’m sure to have missed something. Please [file an issue](https://github.com/j9t/obsohtml/issues) or contact me directly if you spot a problem or have a suggestion.

## Acknowledgments

Thanks to [@mattbrundage](https://github.com/mattbrundage), [@FabianBeiner](https://github.com/FabianBeiner), and [@AndrewMac](https://github.com/AndrewMac) for helping to make ObsoHTML better!

***

You might like some of my other work:

* Optimization tools: [hihtml](https://github.com/j9t/hihtml) · [HTML Minifier](https://github.com/j9t/html-minifier) · [CSS Dedup](https://github.com/j9t/css-dedup) · [Image Guard](https://github.com/j9t/image-guard) · [more](https://github.com/j9t?tab=repositories)
* Defense tools: [AWAGAM TLD, Domain, and URL Blocker](https://iadefensa.com/solutions/awagam-chromium/) · [Middleman Alerter](https://iadefensa.com/solutions/middleman-alerter-chromium/) · [New Tab Traffic Randomizer](https://iadefensa.com/solutions/new-tab-traffic-randomizer-chromium/) · [Searcher](https://iadefensa.com/solutions/searcher-chromium/) · [more](https://iadefensa.com/solutions/)
* Resources for quality web development: [Articles](https://meiert.com/topics/development/) · [Books](https://meiert.com/topics/books/) · [News](https://dxsrc.org/) · [Terminology](https://webglossary.info/)