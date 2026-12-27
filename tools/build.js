// node tools/build.js → 저장소 맨 위의 index.html 한 파일 (GitHub Pages 가 바로 보여 준다). 그림은 img/ 폴더에 따로 둔다.
"use strict";
const fs = require("fs"), path = require("path"), R = path.join(__dirname, ".."), rd = (f) => fs.readFileSync(path.join(R, "src", f), "utf8");
const txt = rd("story.txt"), story = require("./compile.js")(txt);
const ver = require("crypto").createHash("sha1").update(JSON.stringify(story.ops)).digest("hex").slice(0, 8);
const js = { "story.js": `const STORY_VER = "${ver}";\nconst STORY = ${JSON.stringify(story).replace(/</g, "\\u003c")};\n` };
let html = rd("index.html").replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${rd("style.css")}</style>`);
html = html.replace(/<script src="([\w.]+)"><\/script>/g, (_, f) => `<script>\n${js[f] || rd(f)}</script>`);
fs.writeFileSync(path.join(R, "index.html"), html); console.log("index.html", Buffer.byteLength(html), "bytes", ver);
