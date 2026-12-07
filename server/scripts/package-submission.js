import { mkdir, readdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../../', import.meta.url));
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = path.join(root, 'submission', `ExamPrep-${stamp}`);
const allowedRoots = ['client', 'server', 'docs'];
const skipped = new Set(['node_modules', 'dist', 'uploads', '.local-mongodb', '.mongodb-binaries', '.mail-preview', '.git']);
const extensions = new Set(['.js', '.jsx', '.css', '.html', '.json', '.md', '.txt', '.png', '.jpeg', '.jpg', '.pdf', '.example', '.kt', '.kts', '.xml', '.toml']);
await mkdir(output, { recursive: true });
async function copy(source, destination) {
  for (const entry of await readdir(source, { withFileTypes: true })) {
    if (skipped.has(entry.name) || entry.name === '.env' || entry.name.startsWith('.env.')) continue;
    const origin = path.join(source, entry.name), target = path.join(destination, entry.name);
    if (entry.isDirectory()) { await mkdir(target, { recursive: true }); await copy(origin, target); }
    else if (entry.isFile() && extensions.has(path.extname(entry.name))) await copyFile(origin, target);
  }
}
for (const directory of allowedRoots) { await mkdir(path.join(output, directory), { recursive: true }); await copy(path.join(root, directory), path.join(output, directory)); }
for (const file of ['package.json', 'package-lock.json', 'README.md', 'CHECKS.md', '.gitignore']) await copyFile(path.join(root, file), path.join(output, file));
// Explicitly include configuration templates while excluding live .env files.
for (const directory of ['server', 'client']) await copyFile(path.join(root, directory, '.env.example'), path.join(output, directory, '.env.example'));
if (process.platform === 'win32') {
  const quoted = value => "'" + value.replaceAll("'", "''") + "'";
  const result = spawnSync('powershell.exe', ['-NoProfile', '-Command', `Compress-Archive -LiteralPath ${quoted(output)} -DestinationPath ${quoted(output + '.zip')}`], { stdio: 'inherit', windowsHide: true });
  if (result.status !== 0) throw new Error('Source folder created, but ZIP creation failed.');
  console.log(`Submission source ZIP: ${output}.zip`);
} else console.log(`Submission source folder: ${output}`);
console.log('Excluded live configuration, private files, database data, mail previews, dependencies and build artifacts.');
