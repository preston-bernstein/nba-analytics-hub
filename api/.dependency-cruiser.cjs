// Dependency contract for api (core-logic pack). Core is src/core: query parameter parsing and season-average mapping. Edge is everything else: Express routes, the database, docs and app wiring.
// Run it: `npx depcruise --config .dependency-cruiser.cjs src`. The rules are in the shared builder.
const { contract } = require('../.dependency-cruiser.base.cjs');

module.exports = contract({
  core: '^src/core/',
  edge: '^src/(?!core/)',
  tsconfig: '../tsconfig.depcruise.json',
});
