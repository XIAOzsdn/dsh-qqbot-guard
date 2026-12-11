import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { BACKENDS, resolveBackendConfig, resolveBackendProfile, probeTcp, spawnBackend, wsTarget } from '../lib/onebot-backend.js';
import { inferBackendId, normalizeSettings } from '../lib/config.js';

test('wsTarget 解析 ws/wss 地址', () => {
  assert.deepEqual(wsTarget('ws://127.0.0.1:3001'), { host: '127.0.0.1', port: 3001 });
  assert.deepEqual(wsTarget('wss://example.com/onebot'), { host: 'example.com', port: 80 });
  assert.deepEqual(wsTarget('ws://[::1]:3001'), { host: '::1', port: 3001 });
  assert.equal(wsTarget('not-a-url'), null);
  assert.equal(wsTarget(''), null);
});

test('probeTcp：监听中的端口可连，未监听返回 false', async () => {
  const server = createServer(() => {});
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    assert.equal(await probeTcp('127.0.0.1', port, 1000), true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  assert.equal(await probeTcp('127.0.0.1', port, 300), false);
});

test('spawnBackend：空命令返回错误，不抛异常', () => {
  const r = spawnBackend('');
  assert.equal(r.ok, false);
  assert.match(r.error, /启动命令/);
});

test('协议端预设：默认 Lagrange，未知 id 回退 Lagrange', () => {
  assert.equal(resolveBackendProfile('lagrange').id, 'lagrange');
  assert.equal(resolveBackendProfile('napcat').webuiUrl, 'http://127.0.0.1:6099');
  assert.equal(resolveBackendProfile('llonebot').id, 'llonebot');
  assert.equal(resolveBackendProfile('gocqhttp').wsUrl, 'ws://127.0.0.1:6700');
  // 空值 / 未知值都回退默认 Lagrange
  assert.equal(resolveBackendProfile('').id, 'lagrange');
  assert.equal(resolveBackendProfile('whatever').id, 'lagrange');
  assert.ok(Object.keys(BACKENDS).includes('custom'));
});

test('resolveBackendConfig：用户填写优先，留空用预设', () => {
  const lagrange = resolveBackendConfig({ backend: 'lagrange', wsUrl: '' });
  assert.equal(lagrange.wsUrl, 'ws://127.0.0.1:8081');
  const napcat = resolveBackendConfig({ backend: 'napcat', wsUrl: '' });
  assert.equal(napcat.wsUrl, 'ws://127.0.0.1:3001');
  assert.equal(napcat.webuiUrl, 'http://127.0.0.1:6099');
  const custom = resolveBackendConfig({ backend: 'custom', wsUrl: 'ws://10.0.0.2:9000', startCommand: 'run.bat' });
  assert.equal(custom.wsUrl, 'ws://10.0.0.2:9000');
  assert.equal(custom.startCommand, 'run.bat');
});

test('老配置按端口推断协议端（避免 NapCat 被误判成默认 Lagrange）', () => {
  assert.equal(inferBackendId(undefined, 'ws://127.0.0.1:3001', 'lagrange'), 'napcat');
  assert.equal(inferBackendId('', 'ws://127.0.0.1:8081/onebot', 'lagrange'), 'lagrange');
  assert.equal(inferBackendId('', 'ws://127.0.0.1:6700', 'lagrange'), 'gocqhttp');
  assert.equal(inferBackendId('', '', 'lagrange'), 'lagrange');
  // 显式填写优先于端口推断
  assert.equal(inferBackendId('llonebot', 'ws://127.0.0.1:8081', 'lagrange'), 'llonebot');
  // 走完整归一化：老配置只有 wsUrl 时也能推断出 napcat
  const out = normalizeSettings({ napcat: { enabled: true, wsUrl: 'ws://127.0.0.1:3001' } });
  assert.equal(out.value.napcat.backend, 'napcat');
  assert.equal(out.errors.filter((e) => !e.includes('已忽略')).length, 0);
});
