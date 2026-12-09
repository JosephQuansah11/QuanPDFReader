import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const appDir = path.join(__dirname, 'app');
const buildDir = path.join(__dirname, 'build');

console.log('1/3 Building FolioPress web bundle...');
execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });

fs.rmSync(appDir, { recursive: true, force: true });
fs.mkdirSync(appDir, { recursive: true });
fs.mkdirSync(buildDir, { recursive: true });

console.log('2/3 Bundling embedded Express + Gemini API server...');
const esbuildBin = path.join(
  rootDir,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'esbuild.cmd' : 'esbuild'
);
const serverEntry = path.join(rootDir, 'server.ts');
const serverOut = path.join(appDir, 'server.cjs');

execSync(
  `"${esbuildBin}" "${serverEntry}" --bundle --platform=node --target=node20 --format=cjs --external:vite --outfile="${serverOut}"`,
  { cwd: rootDir, stdio: 'inherit' }
);

console.log('3/3 Copying compiled static assets and app icon...');
fs.cpSync(path.join(rootDir, 'dist'), path.join(appDir, 'dist'), {
  recursive: true,
  force: true,
});

const iconSource = path.join(rootDir, 'public', 'pwa-512x512.png');
if (fs.existsSync(iconSource)) {
  fs.copyFileSync(iconSource, path.join(buildDir, 'icon.png'));
}

console.log('Desktop bundle ready in desktop/app.');
