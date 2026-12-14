// Dependency contract for packages/players (core-logic pack). Core is src/domain and src/types: leaderboard columns, paging and season types. Edge is src/client.
// Run it: `npx depcruise --config .dependency-cruiser.cjs src`. The rules are in the shared builder.
const { contract } = require('../../.dependency-cruiser.base.cjs');

module.exports = contract({
  core: '^src/(domain|types)/',
  edge: '^src/client/',
  tsconfig: '../../tsconfig.depcruise.json',
});
