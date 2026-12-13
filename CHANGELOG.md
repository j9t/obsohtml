# Changelog

As of version 1.10.0, all notable changes to ObsoHTML are documented in this file, which is (mostly) AI-generated and (always) human-edited. Dependency updates may or may not be called out specifically.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and the project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

* Ensured `<` followed by anything but a letter doesn’t start a tag, so comparisons and text like `a < b` no longer lead to reported attributes (like `border` in `if (a < b) { const border = 1; }`), and `< font>` is no longer reported
* Skipped comments, the text of `textarea` and `title`, and SVG and MathML, which have `image`, `align`, and the like of their own (HTML in SVG’s `foreignObject` is still checked)
* Ensured obsolete element names in quoted attribute values (like `<img alt="<center>">`) aren’t reported
* Ensured capitalized components and type arguments in JavaScript and TypeScript files (like `<Image>`, `<Center>`, or `useRef<Element>`), and their props, aren’t reported
* Ensured identifiers and strings in JSX prop expressions (like `border` in `<div value={a ? border : b}>`) aren’t reported

### Added

* Added a `jsx` option to `checkMarkup()` and `locateMarkup()`, under which tag names are case-sensitive and capitalized tags are components; the CLI uses it for `.js`, `.jsx`, `.ts`, and `.tsx` files
* Documented limitations in the README

### Changed

* Sped up `locateMarkup()` and `checkMarkup()` by roughly 15–40%, by checking elements and attributes in a single scan of each document

## [2.1.1] - 2026-10-14

### Added

* Added a benchmark with a generated corpus (`npm run benchmark`)

### Changed

* Sped up `locateMarkup()` and `checkMarkup()` by roughly 80–95%, by scanning documents once for all obsolete elements rather than once per element, skipping the line index for clean documents, and stopping the attribute scan once every obsolete attribute is found

## [2.1.0] - 2026-10-13

### Fixed

* Ensured obsolete attributes are detected after unquoted values containing quotes (like `<img alt=Don't align=left>`), by treating quotes as value delimiters only right after `=`
* Ensured custom elements and attributes that merely start with an obsolete name (like `<font-awesome-icon>` or `align-content`) aren’t reported

### Added

* Added `locateMarkup()`, returning every obsolete element and attribute with its line and column

### Changed

* Changed command line output to report each occurrence with its location (`path:line:col`), rather than each name once per file
* Changed attribute detection to scan each tag once, keeping it linear on long, unclosed tags

## [2.0.1] - 2026-10-02

### Changed

* Replaced `commander` with Node’s built-in `util.parseArgs()` for command line parsing, removing the `commander` dependency

## [2.0.0] - 2026-08-12

### Changed

* **BREAKING:** Changed to default to the current directory instead of the user’s home directory when no path is given
* **BREAKING:** Removed `-f`/`--folder`, replaced by the positional argument
* Accepted the path as a positional argument (`obsohtml path/to/folder`)
* Changed to fail with a message and a non-zero exit when the given path doesn’t exist

## [1.10.2] - 2026-08-02

### Changed

* Forced update with the latest dependencies

## [1.10.1] - 2026-05-11

### Fixed

- Fixed false positives where obsolete attribute names (e.g., `scrolling`, `background`, `border`) appeared as text inside quoted attribute values (e.g., `content="Infinite scrolling"`)

## [1.10.0] - 2026-04-11

### Added

- Added programmatic API: `checkMarkup(html)` returns `{ elements, attributes }` arrays for use in other tools; `obsoleteElements` and `obsoleteAttributes` are now exported directly
- Added TypeScript declaration file (`src/index.d.ts`)