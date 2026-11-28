// Copies the kit's style pages and their shared _lib into ./styles so HyperFrames can serve them
// (HyperFrames only serves files inside the project folder). Re-run after editing any style page.
import { cpSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), kit = join(here, '..'), out = join(here, 'styles');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
cpSync(join(kit, '_lib'), join(out, '_lib'), { recursive: true });
const pages = readdirSync(kit).filter((f) => f.endsWith('.html') && !f.startsWith('_'));
for (const f of pages) cpSync(join(kit, f), join(out, f));
console.log(`synced ${pages.length} styles + _lib into ${out}`);
