// Render an HTML file in headless Microsoft Edge or Google Chrome and print it to PDF through the
// DevTools protocol, after the page's Mermaid diagrams have been drawn (window.__annex.done).
//
//   node print_pdf.mjs <input.html> <output.pdf> [<diagrams.json>]
//
// The optional third file receives the rendered diagrams as a JSON list of SVG strings.
// Set BROWSER to the browser's path if it isn't found in the usual places. Needs Node.js 22+.

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [input, output, diagramsOut] = process.argv.slice(2);
if (!input || !output) {
  console.error("usage: node print_pdf.mjs <input.html> <output.pdf> [<diagrams.json>]");
  process.exit(1);
}

const browser = [
  process.env.BROWSER,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find(p => p && existsSync(p));
if (!browser) {
  console.error("No Edge or Chrome found: set BROWSER to the browser's path.");
  process.exit(1);
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = 9300 + Math.floor(Math.random() * 600);
const profile = mkdtempSync(join(tmpdir(), "annex-browser-"));
const proc = spawn(browser, [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-gpu", "about:blank",
], { stdio: "ignore" });

async function http(path, method = "GET") {
  for (let i = 0; i < 150; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}${path}`, { method });
      if (r.ok) return r.json();
    } catch { /* not listening yet */ }
    await sleep(200);
  }
  throw new Error("the browser did not start");
}

function devtools(url) {
  const ws = new WebSocket(url);
  const pending = new Map();
  const listeners = [];
  let id = 0;
  ws.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: ok, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : ok(msg.result);
    } else {
      listeners.forEach(fn => fn(msg));
    }
  };
  return {
    opened: new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; }),
    send(method, params = {}) {
      const n = ++id;
      ws.send(JSON.stringify({ id: n, method, params }));
      return new Promise((ok, reject) => pending.set(n, { resolve: ok, reject }));
    },
    on(fn) { listeners.push(fn); },
    close() { ws.close(); },
  };
}

async function evaluate(cdp, expression) {
  const { result } = await cdp.send("Runtime.evaluate", { expression, returnByValue: true });
  return result.value;
}

try {
  const pages = await http("/json/list");
  const target = pages.find(t => t.type === "page") || await http("/json/new?about:blank", "PUT");
  const cdp = devtools(target.webSocketDebuggerUrl);
  await cdp.opened;
  await cdp.send("Page.enable");
  const loaded = new Promise(ok => cdp.on(m => { if (m.method === "Page.loadEventFired") ok(); }));
  await cdp.send("Page.navigate", { url: pathToFileURL(resolve(input)).href });
  await loaded;

  let state = null;
  for (let i = 0; i < 400 && !state?.done; i++) {
    state = JSON.parse(await evaluate(cdp, "JSON.stringify(window.__annex || null)"));
    if (!state?.done) await sleep(150);
  }
  if (!state?.done) throw new Error("the diagrams did not finish rendering");
  if (state.errors.length) {
    console.error(`Diagram problems:\n  ${state.errors.join("\n  ")}`);
    process.exitCode = 2;
  }
  if (diagramsOut) {
    writeFileSync(diagramsOut, await evaluate(cdp,
      "JSON.stringify([...document.querySelectorAll('pre.mermaid')].map(p => p.querySelector('svg')?.outerHTML || ''))"));
  }
  await cdp.send("Emulation.setEmulatedMedia", { media: "print" });
  const pdf = await cdp.send("Page.printToPDF", {
    printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false, generateDocumentOutline: true,
  });
  writeFileSync(output, Buffer.from(pdf.data, "base64"));
  cdp.close();
} finally {
  proc.kill();
  await sleep(600);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold files */ }
}
