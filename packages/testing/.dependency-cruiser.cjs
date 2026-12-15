// Dependency contract for packages/testing (core-logic pack). The package is test support: its helpers import vitest on
// purpose, so all of src/lib is edge and there is no core folder. A helper that gains pure logic goes in src/domain.
// Run it: `npx depcruise --config .dependency-cruiser.cjs src`. The rules are in the shared builder.
const { contract } = require('../../.dependency-cruiser.base.cjs');

module.exports = contract({
  core: '^src/domain/',
  edge: '^src/(lib|index\\.ts)',
  tsconfig: '../../tsconfig.base.json',
});
