import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const targets = [new URL('../.env', import.meta.url), new URL('../../client/.env', import.meta.url)];
for (const target of targets) {
  const example = await readFile(new URL(`${target.href}.example`), 'utf8');
  const content = example.replace('replace-this-with-a-random-secret-at-least-32-characters', randomBytes(48).toString('hex'));
  try {
    await writeFile(target, content, { flag: 'wx' });
    console.log(`Created ${fileURLToPath(target)}. Secret values were not printed.`);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    console.log(`Preserved existing ${fileURLToPath(target)}.`);
  }
}
