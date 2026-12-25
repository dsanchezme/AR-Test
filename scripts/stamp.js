// Writes a fingerprint of every script and stylesheet into index.html, or with --check, tests that they are current.
//
// GitHub Pages lets browsers keep each file for ten minutes. Without fingerprints, a phone can combine
// a new page with old scripts. A changed file gets a new address here, so the page and its files always match.
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const PAGE = 'index.html';
const IMPORT_MAP = /(<script type="importmap">)([\s\S]*?)(<\/script>)/;

const stamped = async (file) => {
  const hash = createHash('sha256').update(await readFile(file));
  return `${file}?v=${hash.digest('hex').slice(0, 10)}`;
};

const files = (await readdir('js', { recursive: true })).filter((name) => name.endsWith('.js')).sort();
const imports = {};
for (const name of files) {
  const file = `js/${name.replaceAll('\\', '/')}`;
  imports[`./${file}`] = `./${await stamped(file)}`;
}
const style = await stamped('css/style.css');

const page = await readFile(PAGE, 'utf8');
const json = JSON.stringify({ imports }, null, 2).replaceAll('\n', '\n      ');
const next = page
  .replace(IMPORT_MAP, (_, open, old, close) => `${open}\n      ${json}\n    ${close}`)
  .replace(/css\/style\.css(\?v=\w+)?/, style)
  .replace(/src="js\/main\.js(\?v=\w+)?"/, `src="${imports['./js/main.js'].slice(2)}"`);

if (!process.argv.includes('--check')) {
  if (next !== page) await writeFile(PAGE, next);
} else if (next !== page) {
  console.error('index.html has old fingerprints. Run "npm run format" and commit the result.');
  process.exit(1);
}
