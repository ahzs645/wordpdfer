# Vendored Document Kit

The PDF form reader and Word writer that WordPDFer is built on, copied from
[document-kit](https://github.com/ahzs645/document-kit) as browser modules: `form.mjs` reads a form and lays out its Word document, and
`index.mjs` adds the Word writer. Checking the built copy in means that
neither WordPDFer nor an application that takes it as a submodule has to build Document Kit.

`provenance.json` records the Document Kit revision and the SHA-256 of each file; `npm test` checks them. Do not edit
these files. Make the change in Document Kit, commit it there, then run from WordPDFer's root:

```bash
npm run refresh:document-kit -- /path/to/document-kit
```

`docx`, `fast-xml-parser` and `fflate` are left as imports, so keep WordPDFer's versions within Document Kit's ranges.
Excel ranges as Word tables are left out: a document with one stops with an error.
