import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const doc=new JSDOM(readFileSync('dist/encontros/index.html','utf8')).window.document;
const links=[...doc.querySelectorAll('a[download$=".ics"]')];assert.ok(links.length);
for (const link of links) {
 assert.ok(!link.closest('[data-cancelado="true"]'));
 assert.ok(link.getAttribute('aria-label').startsWith('Salvar '));
 const arquivo=link.getAttribute('href').split('/').pop();
 const ics=readFileSync(`dist/encontros/${arquivo}`,'utf8');
 assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
 assert.equal((ics.match(/BEGIN:VEVENT/g)||[]).length,1);
 assert.ok(ics.replace(/\r\n /g,'').includes(`encontros/#${link.closest('[data-evento]').id}`));
}
assert.match(doc.querySelector('.aviso-calendario').textContent,/não acompanha alterações automaticamente/);
const sitemap=readFileSync('dist/sitemap-0.xml','utf8');assert.ok(!sitemap.includes('.ics'));
console.log('Calendário/HTML: downloads reais, correspondência com cada encontro, aviso e sitemap aprovados.');
