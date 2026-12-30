// Optional maintenance only. Serve the committed CSS directly.
const fs = require('node:fs');
const tailwind = require('tailwindcss');

async function refresh() {
  const source = fs.readFileSync('index.html', 'utf8');
  const tokens = source.split(/[\s"'`<>{}=]+/).filter(Boolean);
  const styles = ['theme', 'preflight', 'utilities'].map(name =>
    fs.readFileSync(require.resolve(`tailwindcss/${name}.css`), 'utf8'));
  const compiler = await tailwind.compile(styles.join('\n'));
  fs.writeFileSync('assets/utilities.css', compiler.build(tokens));
}
refresh();
