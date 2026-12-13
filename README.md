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

ObsoHTML doesn’t parse HTML—most of the files it checks, like templates and scripts, aren’t pure HTML. Instead, it looks for tags (`<` followed by a letter) and checks their names and attributes, including tags in strings, as those may end up in a page (like `innerHTML = '<center>'`). It skips what isn’t HTML to check: quoted attribute values, SVG and MathML (except HTML in SVG’s `foreignObject`, `desc`, and `title`, and in MathML’s text elements like `mtext`), comments and the text of `textarea` and `title` (except in JavaScript and TypeScript files, where they may be strings), and, in JavaScript and TypeScript files, capitalized components (like `<Image>`).

This works for most code, but ObsoHTML may still report what isn’t a problem:

* Template expressions in tags, like `border` in `<p {{ border }}>`
* Comparisons without spaces in JavaScript and TypeScript, like `border` in `if(a<b){const border=1;}`, which are read like tags
* Markup following a comment, `textarea`, `title`, `svg`, or `math` that’s never closed, which browsers would ignore, but which ObsoHTML checks, as in code such an opener may just be a string

And it may miss what is a problem:

* Attributes written by template code (like `<td <?= $align ?>>`), and markup put together from parts
* Capitalized HTML in JavaScript and TypeScript strings (like `'<CENTER>'`), which is read like JSX
* HTML in MathML’s `annotation-xml`
* Attributes directly following a quoted value (like `<td class="x"align=left>`)
* In JSX, attributes following a prop that holds markup or `>` (like `align` in `<div title={<b />} align="left">` or `<div onClick={() => go()} align="left">`)

## Background

This started as an experiment, in which I used AI to produce this little HTML quality helper, its tests, and its documentation. While it’s pretty straightforward, I’m sure to have missed something. Please [file an issue](https://github.com/j9t/obsohtml/issues) or contact me directly if you spot a problem or have a suggestion.

## Acknowledgments

Thanks to [@mattbrundage](https://github.com/mattbrundage), [@FabianBeiner](https://github.com/FabianBeiner), and [@AndrewMac](https://github.com/AndrewMac) for helping to make ObsoHTML better!

***

You might like some of my other work:

* Optimization tools: [hihtml](https://github.com/j9t/hihtml) · [HTML Minifier](https://github.com/j9t/html-minifier) · [CSS Dedup](https://github.com/j9t/css-dedup) · [Image Guard](https://github.com/j9t/image-guard) · [more](https://github.com/j9t?tab=repositories)
* Defense tools: [AWAGAM TLD, Domain, and URL Blocker](https://iadefensa.com/solutions/awagam-chromium/) · [Middleman Alerter](https://iadefensa.com/solutions/middleman-alerter-chromium/) · [New Tab Traffic Randomizer](https://iadefensa.com/solutions/new-tab-traffic-randomizer-chromium/) · [Searcher](https://iadefensa.com/solutions/searcher-chromium/) · [more](https://iadefensa.com/solutions/)
* Resources for quality web development: [Articles](https://meiert.com/topics/development/) · [Books](https://meiert.com/topics/books/) · [News](https://dxsrc.org/) · [Terminology](https://webglossary.info/)