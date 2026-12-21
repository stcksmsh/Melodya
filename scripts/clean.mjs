// Removes build output. Dependencies (node_modules) are left alone. Run from the repo root (npm does).
import { rmSync } from 'node:fs';

for (const dir of ['apps/web/dist', '.tsbuild']) {
  rmSync(dir, { recursive: true, force: true });
}
