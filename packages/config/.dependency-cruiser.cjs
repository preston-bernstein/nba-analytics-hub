// Dependency contract for packages/config (core-logic pack). Core is src/core: time zone lookup. Edge is src/env, which reads the process environment.
// Run it: `npx depcruise --config .dependency-cruiser.cjs src`. The rules are in the shared builder.
const { contract } = require("../../.dependency-cruiser.base.cjs");

module.exports = contract({
  core: "^src/core/",
  edge: "^src/env/",
  tsconfig: "../../tsconfig.depcruise.json",
});
