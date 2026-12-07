import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Mobile review 07/12: the database is in São Paulo (AWS sa-east-1). Functions in iad1 paid a round trip to Brazil per
// query; they run next to the database instead.
const root=resolve(import.meta.dirname,'..');

test('server functions run in São Paulo, next to the database',()=>{
 const config=JSON.parse(readFileSync(resolve(root,'vercel.json'),'utf8'));
 assert.deepEqual(config.regions,['gru1']);
});
