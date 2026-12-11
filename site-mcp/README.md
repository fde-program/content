# FDE program site explorer (MCP server)

A small, read-only MCP server that lets Claude Code look around this site's source on your own machine and explain how it works: which scripts a lesson loads, where quiz results go, how the pages link together.

It only reads files. It has no tools that write, run commands or reach the network, and it never lists or opens git internals, `.env` files, keys or the deployment-only `run-config.js`.

## What it gives Claude

| Tool | What it answers |
| --- | --- |
| `site_map` | The top-level pages, folders, lessons by week, and which docs to read first. |
| `list_files` | What is in a folder, up to three levels deep. |
| `read_file` | Part of a text file with line numbers, 200 lines at a time by default. |
| `search` | Every line that mentions a word or phrase, as `file:line` matches. |
| `describe` | How a page or script is wired: stylesheets, scripts in load order, globals it sets, which pages load a script, and any storage, network calls or outside hosts it uses. |

Answers are capped at about 20,000 characters, so a session stays cheap.

## Set it up

You need Node.js 18 or newer and Claude Code.

1. Get a copy of the site:

   ```
   git clone https://github.com/fde-program/content.git
   cd content
   ```

2. Add the server to Claude Code, from inside that folder:

   ```
   claude mcp add fde-site -- node "$PWD/site-mcp/server.mjs"
   ```

   On Windows PowerShell, use `"$PWD\site-mcp\server.mjs"` for the path.

3. Start `claude` in the same folder and run `/mcp`. You should see `fde-site` connected with five tools.

To point it at a copy somewhere else, add `--root /path/to/content` after the path to `server.mjs`.

## Things to ask

- "Give me a map of this site, then explain what happens in the browser when a learner answers a quiz question."
- "Which scripts does Week 1 Day 1 load, and in what order? What does each one do?"
- "Where does progress get saved, and what leaves the browser?"
- "How is the redesigned site in `next/` different from the current lessons?"

## Check it

```
node --test site-mcp/server.test.mjs
```

The tests cover the MCP handshake, every tool, and the refusals: paths outside the site, links that lead out of it, secrets files, git internals and binary files.
