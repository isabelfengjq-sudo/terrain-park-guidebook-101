// Loads the body rig (vendor/human.js, a plain script that defines one global `Human`) into its own context.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = function loadHuman() {
  const ctx = { console, performance: { now: () => Date.now() }, setTimeout };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'vendor', 'human.js'), 'utf8'), ctx, { filename: 'human.js' });
  const H = ctx.Human;
  require('./outfits')(H);
  return H;
};
