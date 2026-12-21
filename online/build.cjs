const fs = require('node:fs'), path = require('node:path');
require('../build.js');
const root = path.join(__dirname, '..', 'dist'), target = path.join(root, 'online');
fs.mkdirSync(target, { recursive: true });
const html = fs.readFileSync(path.join(root, 'criaturas.html'), 'utf8');
if (!html.includes('<head>')) throw new Error('No se encuentra <head>');
fs.writeFileSync(path.join(target, 'index.html'), html.replace('<head>', '<head>\n<meta name="referrer" content="no-referrer">\n<script>window.__TONAVIA_ONLINE=true;</script>'));
console.log('Versión online aislada en dist/online');
