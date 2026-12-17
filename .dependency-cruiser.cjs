// Dependency contract for the workspace root (core-logic pack). The root holds shared tooling only: scripts under tools/ and
// the repo config files. There is no core here, so the core rules match nothing; the cycle rule still applies.
// Run it: `npx depcruise --config .dependency-cruiser.cjs .`. Each workspace project carries its own contract.
const { contract } = require('./.dependency-cruiser.base.cjs');

module.exports = contract({
  core: '^tools/core/',
  edge: '^tools/(?!core/)',
  exclude: '^(api|web|web-e2e|packages|node_modules|\\.nx|\\.git)/',
});
