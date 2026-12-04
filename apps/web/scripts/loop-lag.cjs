// CI evidence (WP-0134): was the web server's event loop blocked while browser requests waited for it?
// Loaded with NODE_OPTIONS=--require in CI only. One line per stall over 300 ms, into the same log as the BFF lines,
// so their order shows whether the BFF requests started only after the stall ended.
const name = require("node:path").basename(process.argv[1] ?? "node");
let last = Date.now();
setInterval(() => {
  const now = Date.now();
  const lag = now - last - 100;
  if (lag > 300) console.log(`web loop stall ${lag}ms pid=${process.pid} ${name} ended ${new Date(now).toISOString()}`);
  last = now;
}, 100).unref();
