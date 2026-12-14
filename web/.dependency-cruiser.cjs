// Dependency contract for web (core-logic pack). Core is src/core: leaderboard formatting and season options. Edge is everything else: React pages, hooks, stores, API calls and mocks.
// Run it: `npx depcruise --config .dependency-cruiser.cjs src`. The rules are in the shared builder.
const { contract } = require('../.dependency-cruiser.base.cjs');

module.exports = contract({
  core: '^src/core/',
  edge: '^src/(?!core/)',
  tsconfig: '../tsconfig.depcruise.json',
  features: '^src/app/(games|players)/',
});
