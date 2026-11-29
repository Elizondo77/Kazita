import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const packageJsonPath = path.join(rootDir, 'package.json');
const typesPath = path.join(rootDir, 'src', 'types.ts');
const androidGradlePath = path.join(rootDir, 'android', 'app', 'build.gradle');
const kotlinGradlePath = path.join(rootDir, 'android-native', 'app', 'build.gradle.kts');
const kotlinModelsPath = path.join(
  rootDir,
  'android-native',
  'app',
  'src',
  'main',
  'java',
  'com',
  'kazita',
  'app',
  'model',
  'KazitaModels.kt'
);

const args = process.argv.slice(2);
const syncAndroidOnly = args.includes('--sync-android');
const setArg = args.find((arg) => arg.startsWith('--set='));
const fromArg = args.find((arg) => arg.startsWith('--from='));

function parseVersion(raw) {
  const cleaned = String(raw || '').trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) {
    throw new Error(`Formato de versión inválido: "${raw}". Se esperaba X.Y.Z`);
  }
  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: Number.parseInt(match[3], 10),
  };
}

function incrementRollover({ major, minor, patch }) {
  let nextPatch = patch + 1;
  let nextMinor = minor;
  let nextMajor = major;

  if (nextPatch >= 10) {
    nextPatch = 0;
    nextMinor += 1;
  }
  if (nextMinor >= 10) {
    nextMinor = 0;
    nextMajor += 1;
  }

  return {
    major: nextMajor,
    minor: nextMinor,
    patch: nextPatch,
    version: `${nextMajor}.${nextMinor}.${nextPatch}`,
    versionCode: Math.max(1, nextMajor * 100 + nextMinor * 10 + nextPatch),
  };
}

const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
const current = parseVersion(pkg.version || '2.1.0');

let targetVersion = `${current.major}.${current.minor}.${current.patch}`;
let targetCode = Math.max(1, current.major * 100 + current.minor * 10 + current.patch);

if (!syncAndroidOnly) {
  if (setArg) {
    const exact = parseVersion(setArg.slice('--set='.length));
    targetVersion = `${exact.major}.${exact.minor}.${exact.patch}`;
    targetCode = Math.max(1, exact.major * 100 + exact.minor * 10 + exact.patch);
  } else {
    const base = fromArg ? parseVersion(fromArg.slice('--from='.length)) : current;
    const next = incrementRollover(base);
    targetVersion = next.version;
    targetCode = next.versionCode;
  }

  pkg.version = targetVersion;
  fs.writeFileSync(packageJsonPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

  if (fs.existsSync(typesPath)) {
    const typesContent = fs.readFileSync(typesPath, 'utf8');
    const updatedTypes = typesContent.replace(
      /export const KAZITA_APP_VERSION = '[^']+';/,
      `export const KAZITA_APP_VERSION = '${targetVersion}';`
    );
    fs.writeFileSync(typesPath, updatedTypes, 'utf8');
  }

  if (fs.existsSync(kotlinModelsPath)) {
    const ktContent = fs.readFileSync(kotlinModelsPath, 'utf8');
    const updatedKt = ktContent.replace(
      /const val KAZITA_APP_VERSION = "[^"]+"/,
      `const val KAZITA_APP_VERSION = "${targetVersion}"`
    );
    fs.writeFileSync(kotlinModelsPath, updatedKt, 'utf8');
  }
}

if (fs.existsSync(androidGradlePath)) {
  let gradle = fs.readFileSync(androidGradlePath, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${targetCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]+"/, `versionName "${targetVersion}"`);
  fs.writeFileSync(androidGradlePath, gradle, 'utf8');
}

if (fs.existsSync(kotlinGradlePath)) {
  let kts = fs.readFileSync(kotlinGradlePath, 'utf8');
  kts = kts.replace(/versionCode\s*=\s*\d+/, `versionCode = ${targetCode}`);
  kts = kts.replace(/versionName\s*=\s*"[^"]+"/, `versionName = "${targetVersion}"`);
  fs.writeFileSync(kotlinGradlePath, kts, 'utf8');
}

process.stdout.write(`${targetVersion}\n`);
