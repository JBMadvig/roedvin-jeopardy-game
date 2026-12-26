// The CLI emits modules even for older browser targets. Bundle the AOT-compiled
// TV entry as a classic script and reuse the main build's stylesheet and fonts.
import { build } from 'esbuild';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

const dir = 'dist/web/browser';
const css = (await readdir(dir)).find((name) => /^styles-.*\.css$/.test(name));
if (!css) throw new Error('Missing quiz stylesheet');
const result = await build({
  entryPoints: ['dist/tv/browser/main.js'],
  outdir: dir,
  entryNames: 'tv-[hash]',
  bundle: true,
  format: 'iife',
  target: 'chrome56',
  minify: true,
  metafile: true,
});
const script = Object.keys(result.metafile.outputs).find((file) => file.endsWith('.js'));
const html = await readFile('src/tv.html', 'utf8');
await writeFile(dir + '/tv.html', html.replace('tv.js', basename(script)).replace('tv.css', css));
