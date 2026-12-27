import { readFileSync, writeFileSync } from "node:fs";
const read = (f) => readFileSync("dist/" + f, "utf8");
const html = read("index.html")
  .replace(
    /<script [^>]*src="([^"]+)"><\/script>/,
    (_, src) =>
      '<script type="module">' +
      read(src).replace(/<\/script/gi, "<\\/script") +
      "</script>",
  )
  .replace(
    /<link rel="stylesheet" [^>]*href="([^"]+)">/,
    (_, src) => "<style>" + read(src) + "</style>",
  )
  .replace(
    "<head>",
    `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">`,
  );
if (!html.includes("<style>") || html.includes("crossorigin src="))
  throw Error("Incomplete offline bundle");
writeFileSync("dist/index.html", html);
