import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const doc=new JSDOM(readFileSync('dist/encontros/index.html','utf8')).window.document;
const links=[...doc.querySelectorAll('a[href*="calendar.google.com/calendar/render"]')];
assert.ok(links.length, 'deve haver links para o Google Agenda');
assert.equal(doc.querySelectorAll('a[download$=".ics"]').length, 0, 'não deve haver download de .ics');
for (const link of links) {
  const card = link.closest('[data-evento]');
  assert.ok(card, 'link deve estar dentro de um card de evento');
  assert.ok(!link.closest('[data-cancelado="true"]'), 'evento cancelado não deve oferecer calendário');
  const label = link.getAttribute('aria-label') || '';
  assert.match(label, /Google Agenda/);
  assert.match(label, new RegExp(card.querySelector('.evento__nome').textContent.trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert.equal(link.getAttribute('target'), '_blank');
  assert.match(link.getAttribute('rel') || '', /noopener/);
  const url = new URL(link.getAttribute('href'));
  assert.equal(url.origin + url.pathname, 'https://calendar.google.com/calendar/render');
  assert.equal(url.searchParams.get('action'), 'TEMPLATE');
  assert.ok(url.searchParams.get('text'));
  assert.ok(url.searchParams.get('dates'));
  assert.ok(url.searchParams.get('details'));
  assert.ok(url.searchParams.get('location'));
  assert.ok(url.searchParams.get('details').includes(`encontros/#${card.id}`), 'descrição deve referenciar a âncora do encontro');
  assert.equal(url.searchParams.get('text'), card.querySelector('.evento__nome').textContent.trim());
}
const aviso = doc.querySelector('.aviso-calendario').textContent;
assert.match(aviso, /não acompanha alterações automaticamente/);
assert.match(aviso, /Google Agenda/);
const icsFiles = readdirSync('dist/encontros').filter(f => f.endsWith('.ics'));
assert.ok(icsFiles.length, 'rotas .ics devem continuar sendo geradas');
for (const arquivo of icsFiles) {
  const ics = readFileSync(`dist/encontros/${arquivo}`, 'utf8');
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 1);
}
const sitemap = readFileSync('dist/sitemap-0.xml', 'utf8');
assert.ok(!sitemap.includes('.ics'));
console.log('Calendário/HTML: links Google Agenda, sem download .ics, correspondência com cada encontro, aviso e sitemap aprovados.');
