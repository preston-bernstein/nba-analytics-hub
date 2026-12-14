// Dependency contract for packages/games (core-logic pack). Core is src/domain and src/types: game rules and data shapes. Edge is src/client (HTTP clients) and src/testing (mock data).
// Run it: `npx depcruise --config .dependency-cruiser.cjs src`. The rules are in the shared builder.
const { contract } = require("../../.dependency-cruiser.base.cjs");

module.exports = contract({
  core: "^src/(domain|types)/",
  edge: "^src/(client|testing)/",
  tsconfig: "../../tsconfig.depcruise.json",
});
