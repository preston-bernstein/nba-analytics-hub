// Point each @nba-analytics-hub/* dependency of ./package.json at its copy in ./workspace_modules,
// so npm can resolve a lockfile without asking the registry. Run in api/dist after `nx prune`.
import { readFileSync, writeFileSync } from 'node:fs';

const scope = '@nba-analytics-hub/';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
for (const name of Object.keys(pkg.dependencies ?? {})) {
  if (name.startsWith(scope)) pkg.dependencies[name] = `file:./workspace_modules/${name}`;
}
writeFileSync('package.json', `${JSON.stringify(pkg, null, 2)}\n`);
