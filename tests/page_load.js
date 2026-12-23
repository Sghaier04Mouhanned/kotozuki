// Loads the page's script parts in order, as the browser does (plain scripts sharing one scope),
// against a stand-in for the browser: every browser name is a do-nothing object. Code that runs
// while the page loads may only use what its own part or an earlier one defines: a name an
// app part declares but hasn't run yet fails, as it would in the browser. Used by test_page.py.
//
//     node tests/page_load.js app/static/js/base.js ... app/static/js/boot.js
const vm = require("vm");
const fs = require("fs");

const stub = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : stub),
  apply: () => stub,
  construct: () => stub,
  set: () => true,
  has: () => true,
});
const files = process.argv.slice(2);
// The names the parts declare at the top level: only these can be missing for real.
const declared = new Set();
for (const file of files) {
  const top = /^(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm;
  for (const m of fs.readFileSync(file, "utf8").matchAll(top)) declared.add(m[1]);
}
const real = { console, setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
  queueMicrotask: () => {}, URL, URLSearchParams, TextEncoder, TextDecoder, JSON, Math, Date, Promise };
const global = new Proxy(real, {
  has: (t, k) => k in t || (typeof k === "string" && !declared.has(k)),
  get: (t, k) => {
    if (k in t) return t[k];
    if (declared.has(k)) throw new ReferenceError(`${String(k)} is used before its part has loaded`);
    return stub;
  },
});
vm.createContext(global);
process.on("unhandledRejection", () => {});  // boot()'s requests, answered by the stand-in

let failed = false;
for (const file of files) {
  try {
    vm.runInContext(fs.readFileSync(file, "utf8"), global, { filename: file });
  } catch (err) {
    if (err.name === "ReferenceError" || err.name === "SyntaxError") {
      console.log(`${file}: ${err.name}: ${err.message}`);
      failed = true;
    }  // anything else is the stand-in not behaving like a browser, not the page
  }
}
console.log(failed ? "FAILED" : "LOADED");
process.exit(failed ? 1 : 0);
