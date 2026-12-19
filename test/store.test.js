import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../lib/store.js';

function tmpBase() {
  return mkdtempSync(join(tmpdir(), 'qqbot-guard-store-'));
}

test('saveSettings 同时写 settings.json 与 settings.bak.json', () => {
  const base = tmpBase();
  try {
    const dir = join(base, 'qqbot-guard', 'web', 'qqbot-guard');
    const store = new Store(dir);
    assert.equal(store.saveSettings({ ...store.settings, napcat: { ...store.settings.napcat, manualMode: true, wsPort: 3555 } }), true);
    assert.ok(existsSync(join(dir, 'settings.json')));
    assert.ok(existsSync(join(dir, 'settings.bak.json')));
    const saved = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8'));
    assert.equal(saved.napcat.manualMode, true);
    assert.equal(saved.napcat.wsPort, 3555);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('主 settings.json 缺失时从同目录备份恢复', () => {
  const base = tmpBase();
  try {
    const dir = join(base, 'qqbot-guard', 'web', 'qqbot-guard');
    const store = new Store(dir);
    store.saveSettings({ ...store.settings, napcat: { ...store.settings.napcat, manualMode: true, wsPort: 4001 } });
    rmSync(join(dir, 'settings.json'));
    const restored = new Store(dir);
    assert.equal(restored.settings.napcat.manualMode, true);
    assert.equal(restored.settings.napcat.wsPort, 4001);
    assert.ok(existsSync(join(dir, 'settings.json')), '恢复后应重新落盘');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('数据目录变化（换 profile / 覆盖安装）时从相邻 qqbot-guard 目录迁移配置', () => {
  const base = tmpBase();
  try {
    const oldDir = join(base, 'qqbot-guard', 'desktop', 'qqbot-guard');
    const newDir = join(base, 'qqbot-guard', 'web', 'qqbot-guard');
    mkdirSync(oldDir, { recursive: true });
    writeFileSync(join(oldDir, 'settings.json'), JSON.stringify({
      napcat: { manualMode: true, backend: 'custom', wsPort: 3555, wsHost: '127.0.0.1' },
    }));
    const store = new Store(newDir);
    assert.equal(store.settings.napcat.manualMode, true);
    assert.equal(store.settings.napcat.backend, 'custom');
    assert.equal(store.settings.napcat.wsPort, 3555);
    assert.ok(existsSync(join(newDir, 'settings.json')));
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('不会误读非 qqbot-guard 目录下的 settings.json', () => {
  const base = tmpBase();
  try {
    const otherDir = join(base, 'other-app');
    mkdirSync(otherDir, { recursive: true });
    writeFileSync(join(otherDir, 'settings.json'), JSON.stringify({ napcat: { manualMode: true } }));
    const dir = join(base, 'qqbot-guard', 'web', 'qqbot-guard');
    const store = new Store(dir);
    assert.equal(store.settings.napcat.manualMode, false);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
