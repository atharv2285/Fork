import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const proc = spawn(process.env.PYTHON || "python", ["tests/bridge.py"], {
  cwd: "..",
  env: { ...process.env, PYTHONPATH: "." },
  stdio: ["pipe", "pipe", "inherit"],
});
const queue = [];
createInterface({ input: proc.stdout }).on("line", (line) =>
  queue.shift()(JSON.parse(line)),
);
const dom = new JSDOM('<div id="root"></div>', {
  url: "http://localhost/",
  runScripts: "outside-only",
  pretendToBeVisual: true,
});
const w = dom.window;
w.ResizeObserver = class {
  observe() {}
  disconnect() {}
};
w.fetch = (url, opts = {}) =>
  new Promise((resolve) => {
    queue.push(({ status, data }) =>
      resolve({ ok: status < 400, json: async () => data }),
    );
    proc.stdin.write(
      JSON.stringify({ url, method: opts.method || "GET", body: opts.body }) +
        "\n",
    );
  });
const find = (s) =>
  Array.from(w.document.querySelectorAll("button,a,summary")).find(
    (el) => el.textContent.includes(s) || el.title === s,
  );
async function see(s) {
  for (let n = 0; n < 200; n++) {
    if (w.document.body.textContent.includes(s) || find(s)) return;
    await wait(30);
  }
  throw Error(s + " missing: " + w.document.body.textContent);
}
async function click(s) {
  await see(s);
  assert.ok(find(s), s);
  find(s).click();
  await wait(80);
}
try {
  w.eval(readFileSync("../forklab/static/app.js", "utf8"));
  await see("timeout after commit");
  await see("$10,000 sent");
  await click("Fork from checkpoint");
  await click("Idempotent tool");
  await click("Create branch");
  await see("Passed");
  await click("Compare branches");
  await see("All checks passed");
  await click("Close");
  await click("Baseline");
  await see("timeout after commit");
  await click("Investigate");
  await click("Run two trials");
  await see("2/2 continuations");
  await click("Close");
  await click("Export");
  await see("Convert to regression");
  await click("Close");
  await click("Scenarios");
  await click("Lost shipping receipt");
  await see("2 shipped");
  await click("Events");
  await see("mutation");
  await click("History");
  await see("Original retry");
  await click("Close");
  await click("Docs");
  await see("One-minute walkthrough");
  console.log("Production React + ASGI interaction checks passed");
} finally {
  proc.kill();
  dom.window.close();
}
