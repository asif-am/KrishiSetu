import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const failures = [];
const warnings = [];
const exists = p => fs.existsSync(path.join(root, p));

const required = [
  'apps/farmer-web/src/App.tsx',
  'apps/farmer-web/src/api.ts',
  'services/api/src/server.ts',
  'services/api/src/ai',
  'services/voice/src/voice.ts',
  'services/api/src/models/index.ts',
  'services/api/src/validation/soil.ts',
  'infra/docker/docker-compose.yml',
  '.env.example'
];
for (const p of required) if (!exists(p)) failures.push(`missing required path: ${p}`);

const forbiddenDirs = ['node_modules', '.git', '__pycache__', 'dist', 'build'];
function walk(dir) {
  for (const ent of fs.readdirSync(dir, {withFileTypes:true})) {
    if (forbiddenDirs.includes(ent.name)) { warnings.push(`excluded/generated directory present: ${path.relative(root, path.join(dir, ent.name))}`); continue; }
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full);
    else if (/\.(ts|tsx|js|mjs|json|yml|yaml|env|md)$/.test(ent.name)) {
      const text = fs.readFileSync(full, 'utf8');
      if (/['"](?:development-only-secret|change-me|changeme|password123)['"]/.test(text) || /AIza[0-9A-Za-z_-]{20,}|BEGIN (RSA|OPENSSH|EC|PRIVATE) KEY/.test(text)) {
        failures.push(`possible secret/default credential in ${path.relative(root, full)}`);
      }
    }
  }
}
walk(root);

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
for (const pattern of pkg.workspaces ?? []) {
  const base = pattern.replace('/*','');
  if (!fs.existsSync(path.join(root, base))) failures.push(`workspace base missing: ${pattern}`);
  else for (const child of fs.readdirSync(path.join(root, base), {withFileTypes:true})) {
    if (child.isDirectory() && !fs.existsSync(path.join(root, base, child.name, 'package.json'))) {
      warnings.push(`workspace candidate has no package.json: ${path.join(base, child.name)}`);
    }
  }
}

const compose = fs.readFileSync(path.join(root,'infra/docker/docker-compose.yml'),'utf8');
if (/(:5432|:6379|:8000)\b/.test(compose) && !/127\.0\.0\.1/.test(compose)) warnings.push('compose may expose infrastructure ports beyond localhost');
if (/MONGO_ROOT_PASSWORD:\s*['"]?(mongo|password|changeme)['"]?/i.test(compose)) failures.push('default mongo password remains in compose');

console.log(`QA checks: ${required.length} required paths, ${failures.length} failures, ${warnings.length} warnings`);
for (const f of failures) console.error(`FAIL: ${f}`);
for (const w of warnings) console.warn(`WARN: ${w}`);
if (failures.length) process.exit(1);
console.log('Static production QA passed. Run dependency installation plus typecheck/build in CI before release.');
