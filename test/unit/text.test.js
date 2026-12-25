import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import en from '../../js/text/en.js';
import es from '../../js/text/es.js';

const words = (text) => (text.match(/\{\w+\}/g) ?? []).sort();

test('both languages have the same texts with the same words to fill in', () => {
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort());
  for (const key of Object.keys(en)) assert.deepEqual(words(es[key]), words(en[key]), key);
});
test('every text the page asks for exists, and every text is used', async () => {
  const page = await readFile('index.html', 'utf8');
  const asked = [...page.matchAll(/data-i18n(?:-label)?="(\w+)"/g)].map((match) => match[1]);
  for (const key of asked) assert.ok(key in en, key);

  const files = (await readdir('js')).filter((name) => name.endsWith('.js'));
  const code = (await Promise.all(files.map((name) => readFile(`js/${name}`, 'utf8')))).join('');
  // These keys are put together from a value, such as the chosen side.
  const built = /^(left|right|top|bottom)Side$|^(portrait|landscape)-/;
  for (const key of Object.keys(en)) {
    assert.ok(asked.includes(key) || code.includes(`'${key}'`) || built.test(key), `${key} is not used`);
  }
});
