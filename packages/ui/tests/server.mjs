// Minimal static server for the test fixtures (Node stdlib, no dependency). Takes
// a free port, so every test run has its own server.

import { createServer } from "http";
import { extname } from "path";
import { files } from "./build.mjs";

const types = { ".html": "text/html", ".js": "text/javascript" };

const server = createServer((req, res) => {
  const path = req.url === "/" ? "/index.html" : req.url.split("?")[0];
  if (!Object.hasOwn(files, path)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  res.writeHead(200, { "Content-Type": types[extname(path)] });
  res.end(files[path]);
}).listen(0, () => console.log(`listening on port ${server.address().port}`));

// Stops along with the test run, also when that is killed.
process.stdin.resume().on("end", () => process.exit());
