# jsPDF 4.2.1 (vendored, do not edit in place)

Builds the practice interview report as a PDF in the learner's browser, so **Save as PDF** on
`next/ai-interview.html` downloads a file straight away instead of opening the print window. The
site loads no external scripts, so it is served from here. Obtained on 2026-12-18 with
`npm pack jspdf@4.2.1`. `next/practice.js` loads it only when the learner presses Save as PDF.
The report is drawn with jsPDF's own text and shape calls and its built-in Helvetica font, so
none of jsPDF's optional add-ons (html2canvas, canvg, DOMPurify) are needed or loaded. Nothing
is sent anywhere: the file is made and saved on the learner's device.

- Package: `jspdf@4.2.1` (`"license": "MIT"` in its package.json)
- Tarball `jspdf-4.2.1.tgz` sha1 `6ba0d263999313f91f369ee80ecf235046b2acd8`
  (matches the npm registry's `dist.shasum`), sha256
  `e97bd16e3211928442c631b20dcefa78a8e10dad8ccbe97160b89b214745603a`.
- Kept: `dist/jspdf.umd.min.js` and the package's `LICENSE`, each byte for byte as in the tarball.

| File | sha256 |
| --- | --- |
| `jspdf.umd.min.js` | `e6551fcdc32f09d6853b2c5126d18d01d9447e0da618a41a11ebeee0f6c20d54` |
| `LICENSE` | `dc388ec35ff463288cdde3588a36fd4ed12a45deff053243b37309acc9ef583b` |

`SHA256SUMS` lists both files. Its own sha256 is
`1508dd109061f6dfb10a4878798010b63f1afc2cf3207615a3f0cc3bf39bc723`. `tests/next-resources.test.cjs` pins the
script's hash and checks `SHA256SUMS`.
