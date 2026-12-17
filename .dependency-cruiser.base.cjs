// Shared builder for each project's dependency contract (core-logic pack). A project's `.dependency-cruiser.cjs` names
// its core and edge folders and calls this. Each rule name is the pack rule id.
// Options: core and edge are path regexes; features is an optional regex with one capture, the feature name;
// corePackages is an optional regex for packages the core may import (pure helpers only).
// exclude is an optional regex for paths the cruiser skips, for a root that holds other projects.

const WORKSPACE_TSCONFIG = 'tsconfig.base.json';
const LOCAL_TYPES = [
  'local',
  'localmodule',
  'aliased',
  'aliased-subpath-import',
  'aliased-workspace',
];

function coreNoIoRule(core, corePackages) {
  return {
    name: 'cl-core-no-io',
    comment: 'The core imports no I/O, framework or SDK module.',
    severity: 'error',
    from: { path: core },
    to: {
      dependencyTypesNot: LOCAL_TYPES,
      pathNot: ['^(node:)?path$'].concat(corePackages ? [corePackages] : []),
    },
  };
}

function depsInwardRule(core, edge) {
  return {
    name: 'cl-deps-inward',
    comment: 'Dependencies point inward: edge to core, never back.',
    severity: 'error',
    from: { path: core },
    to: { path: edge },
  };
}

function featureIndependenceRule(features) {
  return {
    name: 'cl-feature-independence',
    comment: 'A feature imports no other feature. Share through the shared folder or the core.',
    severity: 'error',
    from: { path: features },
    to: { path: features, pathNot: features.replace(/\(.*\)/, '$1') },
  };
}

const noCyclesRule = {
  name: 'cl-no-cycles',
  comment: 'No import cycles.',
  severity: 'error',
  from: {},
  to: { circular: true },
};

/**
 * @param {{ core: string, edge: string, tsconfig?: string, features?: string, corePackages?: string, exclude?: string }} project
 * @returns {import('dependency-cruiser').IConfiguration}
 */
function contract({ core, edge, tsconfig = WORKSPACE_TSCONFIG, features, corePackages, exclude }) {
  const featureRules = features ? [featureIndependenceRule(features)] : [];
  return {
    forbidden: [
      coreNoIoRule(core, corePackages),
      depsInwardRule(core, edge),
      ...featureRules,
      noCyclesRule,
    ],
    options: {
      doNotFollow: { path: 'node_modules' },
      exclude: {
        path:
          '^(dist|build|coverage)/|\\.(test|spec|stories)\\.[cm]?[jt]sx?$' +
          (exclude ? `|${exclude}` : ''),
      },
      tsPreCompilationDeps: true,
      tsConfig: { fileName: tsconfig },
    },
  };
}

module.exports = { contract };
