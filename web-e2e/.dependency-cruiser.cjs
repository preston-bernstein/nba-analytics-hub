// Dependency contract for web-e2e (core-logic pack). The project holds Playwright specs and their support code: there is no
// core, so the core rules match nothing; the cycle rule still applies. The cruiser skips spec files, so src/support is checked.
// Run it: `npx depcruise --config .dependency-cruiser.cjs src`. The rules are in the shared builder.
const { contract } = require('../.dependency-cruiser.base.cjs');

module.exports = contract({
  core: '^src/core/',
  edge: '^src/(?!core/)',
  tsconfig: '../tsconfig.base.json',
});
