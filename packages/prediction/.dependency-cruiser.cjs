// Dependency contract for packages/prediction (core-logic pack). Core is src/domain and src/types: prediction mapping and display. Edge is src/client and src/testing.
// Run it: `npx depcruise --config .dependency-cruiser.cjs src`. The rules are in the shared builder.
const { contract } = require('../../.dependency-cruiser.base.cjs');

module.exports = contract({
  core: '^src/(domain|types)/',
  edge: '^src/(client|testing)/',
  tsconfig: '../../tsconfig.depcruise.json',
});
