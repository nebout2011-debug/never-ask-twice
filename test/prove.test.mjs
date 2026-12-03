import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validate } from '../scripts/prove.mjs';

const real = JSON.parse(readFileSync(new URL('../data/tickets.json', import.meta.url), 'utf8')).tickets;
const clone = () => structuredClone(real);

test('real dataset passes', () => {
  const r = validate(real);
  assert.deepEqual(r.errors, []);
  assert.ok(r.counts.tickets >= 30 && r.counts.repeatGroups >= 6);
});
test('too few tickets fails', () => assert.ok(validate(real.slice(0, 5)).errors.some((e) => e.includes('ticket count'))));
test('too few repeat groups fails', () => {
  const t = clone().map((x) => (x.type === 'repeat' && x.group_id !== 'G-HVAC-FREEZE' ? { ...x, type: 'first-time', first_ticket_id: null } : x));
  assert.ok(validate(t).errors.some((e) => e.includes('repeated groups')));
});
test('dangling repeat link fails', () => {
  const t = clone(); t.find((x) => x.type === 'repeat').first_ticket_id = 'T-9999';
  assert.ok(validate(t).errors.some((e) => e.includes('not found')));
});
test('repeat linking to other group fails', () => {
  const t = clone(); const r = t.find((x) => x.type === 'repeat'); r.first_ticket_id = t.find((x) => x.type === 'first-time' && x.group_id !== r.group_id).id;
  assert.ok(validate(t).errors.some((e) => e.includes('does not link')));
});
test('missing field fails', () => { const t = clone(); delete t[0].resolution; assert.ok(validate(t).errors.some((e) => e.includes('missing resolution'))); });
for (const [name, val, msg] of [['phone', 'call 555-867-5309', 'phone'], ['phone parens', '(312) 555 0142', 'phone'], ['email', 'a.b@example.com', 'email'], ['street', 'lives at 42 Maple Street', 'street']]) {
  test(`PII: ${name} fails`, () => { const t = clone(); t[0].customer_note = val; assert.ok(validate(t).errors.some((e) => e.includes(msg))); });
}
