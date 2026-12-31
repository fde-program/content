// The one local file server the proof scripts share. It never reads outside the folder it is given.
import fs from "node:fs";
import path from "node:path";

/* A request handler for http.createServer: files under root, 404 for a folder, a missing file or a path that leads out.
   change: (file, bytes) => what to send, for a script that swaps something in one file. */
export const files = (root, types, change = (file, bytes) => bytes) => {
  const base = path.resolve(root);
  return (req, res) => {
    let name;
    try { name = decodeURIComponent(req.url.split("?")[0]); } catch { name = "\0"; }
    const file = path.resolve(base, "." + path.posix.normalize("/" + name));
    if (name.includes("\0") || !file.startsWith(base + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { "content-type": types[file.split(".").pop()] || "application/octet-stream" });
    res.end(change(file, fs.readFileSync(file)));
  };
};

/* The filter typed after a script's name: plain words, "a|b" for either. No filter picks everything. */
export const chosen = (only, name) => !only || only.split("|").some((word) => name.includes(word));
