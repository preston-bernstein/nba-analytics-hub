// Dependency contract for packages/ui (core-logic pack). Core is src/lib/formatting: date and class-name helpers (clsx and tailwind-merge only join strings). Edge is the React components and hooks.
// Run it: `npx depcruise --config .dependency-cruiser.cjs src`. The rules are in the shared builder.
const { contract } = require("../../.dependency-cruiser.base.cjs");

module.exports = contract({
  core: "^src/lib/formatting/",
  edge: "^src/lib/(components|hooks)/",
  tsconfig: "tsconfig.lib.json",
  corePackages: "(^|/)node_modules/(clsx|tailwind-merge)(/|$)",
});
