# Jopdoc

This Joplin plugin allows for exporting notes from Joplin to the DocX format.

## Requirements

- [Pandoc](https://pandoc.org/installing.html) — required for all exports. Make sure it is on your system PATH.
- [Mermaid CLI](https://github.com/mermaid-js/mermaid-cli) (`mmdc`) — required to render Mermaid diagrams embedded in notes. Install with:

  ```sh
  npm install -g @mermaid-js/mermaid-cli
  ```

  If `mmdc` is not installed, Mermaid code blocks are exported as plain text instead of diagrams — no error is shown.

## More formats from Pandoc are planned, eventually. Probably. Hopefully.