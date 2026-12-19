import assert from 'node:assert/strict';
import { checkBoundaries } from './check-boundaries';

function check(files: Record<string, string>, allowed?: readonly string[]) {
  return checkBoundaries(new Map(Object.entries(files)), allowed);
}

function rejects(rule: string, from: string, source: string) {
  const errors = check({ [from]: source });
  assert.equal(errors.length, 1, source);
  assert.ok(errors[0].startsWith(rule + ' '), errors.join('\n'));
}

const core = 'packages/core/src/domain.ts';
const client = 'app/src/components/Client.tsx';
const web = 'app/src/lib/logic.ts';
const mobile = 'mobile/src/lib/logic.ts';
const mcp = 'packages/mcp/src/stdio.ts';

rejects('A01', core, "import type { Screen } from '../../../mobile/src/screens/Screen'");
rejects('A01', core, "export * from '@binwhere/mcp'");
rejects('A02', core, "import { type ReactNode } from 'react'");
rejects('A02', core, "import fs = require('fs')");
rejects('A02', core, "type Request = import('next/server').NextRequest");
rejects('A03', client, "'use client'; import('@/lib/ai/provider')");
rejects('A03', 'app/src/hooks/useData.ts', "require('node:fs/promises')");
rejects('A03', client, "'use client'; import '@binwhere/mcp'");
assert.deepEqual(check({
  [client]: "'use client'; import { read } from '@/lib/bridge'",
  'app/src/lib/bridge/index.ts': "export { read } from '../storage.js'",
  'app/src/lib/storage.ts': "import { type PathLike, readFile } from 'node:fs'",
}), ['A03 app/src/lib/storage.ts value node:fs']);
rejects('A04', web, "import type { NextRequest } from 'next/server'");
rejects('A04', web, "export * from '@/components/result/ResultPage'");
rejects('A04', web, "import('../app/page')");
rejects('A05', mobile, "export type { State } from '../hooks/location'");
rejects('A05', mobile, "require('../screens/Map')");
rejects('A06', mcp, "import('../../../app/src/data/seo-items')");
rejects('A06', mcp, "require('../../../mobile/src/lib/storage')");
rejects('A07', web, "import { t } from '@binwhere/core/src/i18n'");
rejects('A07', mobile, "import '../../../packages/core/src'");
rejects('A07', web, 'require(moduleName)');
rejects('A07', web, 'import(`./${name}`)');

const cycle = {
  [web]: "import('@/lib/bridge')",
  'app/src/lib/bridge/index.ts': "export * from './inner'",
  'app/src/lib/bridge/inner.ts': "require(`../logic`)",
};
assert.deepEqual(check(cycle), [
  'A08 app/src/lib/logic.ts -> app/src/lib/bridge/index.ts -> app/src/lib/bridge/inner.ts -> app/src/lib/logic.ts',
]);
assert.deepEqual(check({
  ...cycle,
  [web]: "export { type T } from '@/lib/bridge'; import type { T } from './bridge';",
  [core]: "import { z } from 'zod'",
  [client]: "'use client'; import type { Provider } from '@/lib/ai/types'; import '@/lib/logic'",
  [mobile]: "import { t } from '@binwhere/core'",
  [mcp]: "import fs from 'node:fs'",
}), []);

rejects('A06', mcp, "const seoItemsPath = path.resolve('app', 'src', 'data', 'seo-items.ts'); import(seoItemsPath)");
rejects('A07', mcp, "import type { ItemKind } from '../../core/src'");
const legacy = "const target = path.resolve(here, 'legacy.ts'); import(target)";
const allowed = [`A06 ${mcp} value import(target) via path.resolve(here, 'legacy.ts')`];
assert.deepEqual(check({ [mcp]: legacy }, allowed), []);
assert.equal(check({ [mcp]: legacy + '; import(target)' }, allowed).length, 1);
assert.equal(check({ [mcp]: legacy.replace('legacy.ts', 'other.ts') }, allowed).length, 2);
assert.match(check({ [mcp]: '' }, allowed)[0], /Unused exception/);
const typed = 'A05 mobile/src/lib/logic.ts type ../hooks/location';
assert.deepEqual(check({ [mobile]: "import type { T } from '../hooks/location'" }, [typed]), []);
assert.equal(check({ [mobile]: "import { T } from '../hooks/location'" }, [typed]).length, 2);
console.log('PASS A01–A08 dependency forms, client reachability, runtime cycles and exact exceptions');
