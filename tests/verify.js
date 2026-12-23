const fs = require('fs');
const { execSync } = require('child_process');
const files = fs.readdirSync('js').filter(f => f.endsWith('.js'));
for (const f of files) execSync('node --check js/' + f, { stdio: 'inherit' });
console.log('Verified', files.length, 'JS modules.');
