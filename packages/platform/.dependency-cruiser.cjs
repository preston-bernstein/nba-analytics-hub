// Dependency contract for packages/platform (core-logic pack). Core is src/domain and src/types: calendar dates, error and page shapes. Edge is src/client (fetch helpers).
// Run it: `npx depcruise --config .dependency-cruiser.cjs src`. The rules are in the shared builder.
const { contract } = require('../../.dependency-cruiser.base.cjs');

module.exports = contract({
  core: '^src/(domain|types)/',
  edge: '^src/client/',
  tsconfig: '../../tsconfig.depcruise.json',
});
