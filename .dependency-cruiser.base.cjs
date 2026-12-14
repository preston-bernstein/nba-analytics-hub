// Shared builder for each project's dependency contract (core-logic pack). A project's `.dependency-cruiser.cjs` names
// its core and edge folders and calls this. Each rule name is the pack rule id.
// Options: core and edge are path regexes; features is an optional regex with one capture, the feature name;
// corePackages is an optional regex for packages the core may import (pure helpers only).

const WORKSPACE_TSCONFIG = "tsconfig.depcruise.json";

/**
 * @param {{ core: string, edge: string, tsconfig?: string, features?: string, corePackages?: string }} project
 * @returns {import('dependency-cruiser').IConfiguration}
 */
function contract({ core, edge, tsconfig = WORKSPACE_TSCONFIG, features, corePackages }) {
  const allowedInCore = ["^(node:)?path$"].concat(corePackages ? [corePackages] : []);
  const featureRule = features
    ? [
        {
          name: "cl-feature-independence",
          comment: "A feature imports no other feature. Share through the shared folder or the core.",
          severity: "error",
          from: { path: features },
          to: { path: features, pathNot: features.replace(/\(.*\)/, "$1") },
        },
      ]
    : [];
  return {
    forbidden: [
      {
        name: "cl-core-no-io",
        comment: "The core imports no I/O, framework or SDK module.",
        severity: "error",
        from: { path: core },
        to: {
          dependencyTypesNot: ["local", "localmodule", "aliased", "aliased-subpath-import", "aliased-workspace"],
          pathNot: allowedInCore,
        },
      },
      {
        name: "cl-deps-inward",
        comment: "Dependencies point inward: edge to core, never back.",
        severity: "error",
        from: { path: core },
        to: { path: edge },
      },
      ...featureRule,
      {
        name: "cl-no-cycles",
        comment: "No import cycles.",
        severity: "error",
        from: {},
        to: { circular: true },
      },
    ],
    options: {
      doNotFollow: { path: "node_modules" },
      exclude: { path: "^(dist|build|coverage)/|\\.(test|spec|stories)\\.[cm]?[jt]sx?$" },
      tsPreCompilationDeps: true,
      tsConfig: { fileName: tsconfig },
    },
  };
}

module.exports = { contract };
