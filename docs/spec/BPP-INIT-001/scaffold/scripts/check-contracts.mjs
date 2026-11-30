import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const load = n => JSON.parse(readFileSync(new URL('../packages/contracts/source/'+n,import.meta.url),'utf8'));
const api=load('openapi.json');
const ops=Object.values(api.paths).flatMap(p=>Object.entries(p).filter(([k])=>['get','post','put','patch','delete','head','options','trace'].includes(k)).map(([,v])=>v.operationId));
assert.equal(ops.length,78); assert.equal(new Set(ops).size,78);
const tasks=load('task-registry.json').tasks; assert.equal(tasks.length,85); assert.equal(new Set(tasks.map(t=>t.id)).size,85);
console.log('Static contract counts passed; no runtime services verified.');
