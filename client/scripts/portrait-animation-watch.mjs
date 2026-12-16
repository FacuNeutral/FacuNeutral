import { watch } from "node:fs";
import { stat } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";

const root = path.resolve("app/iagro/use-cases/assets/images/chat");
const pending = new Set();
let running = false, timer;
async function drain() {
  if (running) return;
  running = true;
  try {
    while (pending.size) {
      const candidate = pending.values().next().value;
      pending.delete(candidate);
      try {
        const before = await stat(path.join(root, candidate));
        await new Promise(resolve => setTimeout(resolve, 500));
        const after = await stat(path.join(root, candidate));
        if (before.size !== after.size || before.mtimeMs !== after.mtimeMs) { pending.add(candidate); continue; }
        console.log(`Testing original: ${candidate}`);
        await new Promise(resolve => {
          const child = spawn(process.execPath, ["scripts/portrait-animation-test.mjs", ...process.argv.slice(2), "--candidate", candidate], { stdio: "inherit" });
          child.once("exit", resolve); child.once("error", error => { console.error(error.message); resolve(); });
        });
      } catch (error) { console.error(`Original unavailable: ${candidate}: ${error.message}`); }
    }
  } finally { running = false; }
}
const watcher = watch(root, { recursive: true }, (_event, filename) => {
  const candidate = String(filename ?? "").replaceAll("\\", "/");
  if (!/^[a-z0-9-]+\/originals\/[a-z0-9-]+\.png$/.test(candidate)) return;
  pending.add(candidate); clearTimeout(timer); timer = setTimeout(drain, 800);
});
console.log(`Watching original PNGs in ${root}. Keep the canvas dev server running. Visual review is still required.`);
process.on("SIGINT", () => { watcher.close(); clearTimeout(timer); process.exit(); });
