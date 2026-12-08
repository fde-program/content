# Code runner files on our own host

The Week 2 code runner (`next/runner/`) loads the Monaco editor, Pyodide and LangChain's Python wheels from
`https://videos.jestercharles.com/runtime/`, the same R2 bucket as the lesson videos. `runtime.json` pins every
file by sha256 (about 33 MB in all). Nothing here touches learner data: the tool only writes under `runtime/` in the
`fde-lesson-videos` bucket, never deletes, and refuses any other bucket.

## One-time setup, in order

Run from the repo root on a machine with Node 20+ and a wrangler signed in to the Cloudflare account that owns the bucket.

1. Look at the bucket's current CORS rules. `cors set` replaces all of them, so keep any you see.

   ```
   npx wrangler r2 bucket cors list fde-lesson-videos
   ```

   If the list is empty, apply `cors-rule.json` as it is. If it has rules, add them to the `rules` array first.

   ```
   npx wrangler r2 bucket cors set fde-lesson-videos --file tools/runner-runtime/cors-rule.json
   ```

2. Download every file from its public source and check each hash.

   ```
   node tools/runner-runtime/runner-runtime.cjs fetch /tmp/runner-runtime
   ```

3. See the upload commands, then run them. Each sets the content type (`application/wasm` for the wasm file,
   `text/javascript` for `.js` and `.mjs`) and `Cache-Control: public, max-age=31536000, immutable`.

   ```
   node tools/runner-runtime/runner-runtime.cjs upload /tmp/runner-runtime
   node tools/runner-runtime/runner-runtime.cjs upload /tmp/runner-runtime --yes
   ```

4. Read every file back from the live host: status, hash, content type, cache header and CORS.

   ```
   node tools/runner-runtime/runner-runtime.cjs verify
   ```

## Changing a version

Bump the version in the folder name (`pyodide@<version>/`), rebuild `runtime.json` from a tested install, and update
the constants and SRI values at the top of `next/runner/runner.js` and the pins in `next/runner/py/env.py`.
`tests/next-runner.test.cjs` checks that all three agree. Old folders can stay; paths never change in place.
