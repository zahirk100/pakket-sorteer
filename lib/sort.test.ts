import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileRules, routeFor, sortParcel, type Parcel } from './sort.ts';

const routes = [1, 2, 3].map(i => ({ id: String(i), name: 'Route ' + i, color: '#000' }));
const { rules, errors } = compileRules(
  '# test\n3511-3515 1 A\n3513 AB 2 X\n3521AB-3521ZZ 3 C\n9999 7\nonzin', routes);

test('regels inlezen', () => {
  assert.equal(rules.length, 3);
  assert.deepEqual(errors, [5, 6]);
});
test('bereik en preciezere regel wint', () => {
  assert.equal(routeFor(rules, '3512 ZZ')?.route, '1');
  assert.equal(routeFor(rules, '3513ab')?.route, '2');
  assert.equal(routeFor(rules, '3513AC')?.route, '1');
  assert.equal(routeFor(rules, '3521AA'), null);
  assert.equal(routeFor(rules, '3521QQ')?.vak, 'C');
});
test('pakket sorteren', () => {
  const m = new Map<string, Parcel>([['LP0012345678NL', { code: 'LP0012345678NL', postcode: '3514KL', address: 'Straat 1', city: 'Utrecht', stop: '12' }]]);
  const r = sortParcel(' lp0012345678nl ', m, rules);
  assert.equal(r.status, 'ok'); assert.equal(r.route, '1'); assert.equal(r.stop, '12');
  assert.equal(sortParcel('XX-LP0012345678NL-1', m, rules).route, '1');
  assert.equal(sortParcel('ONBEKEND123', m, rules).status, 'unknown');
  const pc = sortParcel('3521 QQ', m, rules);
  assert.equal(pc.manual, true); assert.equal(pc.route, '3');
  assert.equal(sortParcel('1000AA', m, rules).status, 'noroute');
});
