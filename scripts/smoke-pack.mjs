import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

// Packs the repo, installs the tarball into an empty project, then speaks real
// MCP over stdio to the installed `deva-mcp-server` bin: initialize + tools/list.
// Pass a spec (e.g. "@deva-me/mcp-server@0.2.1") to test a registry install instead of the local pack.
const temp = mkdtempSync(join(tmpdir(), 'deva-pack-'));
const run = (command, args, options = {}) => execFileSync(command, args, { encoding: 'utf8', timeout: 180_000, ...options });
try {
  let spec = process.argv[2];
  if (!spec) {
    run('npm', ['pack', '--pack-destination', temp]);
    const [filename] = readdirSync(temp).filter((name) => name.endsWith('.tgz'));
    assert.ok(filename, 'npm pack produced no tarball');
    spec = join(temp, filename);
  }
  const project = join(temp, 'project');
  run('mkdir', ['-p', project]);
  writeFileSync(join(project, 'package.json'), JSON.stringify({ private: true }));
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', spec], { cwd: project });

  const bin = join(project, 'node_modules', '.bin', 'deva-mcp-server');
  const child = spawn(bin, [], {
    cwd: project,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, DEVA_MCP_CONFIG_PATH: join(temp, 'config.json'), DEVA_API_BASE: 'http://127.0.0.1:1', DEVA_API_KEY: 'pack-smoke', DEVA_MCP_LOG_LEVEL: 'error' },
  });
  const pending = new Map();
  let buffer = '';
  child.stdout.on('data', (chunk) => {
    buffer += chunk;
    let index;
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) continue;
      const message = JSON.parse(line);
      pending.get(message.id)?.(message);
    }
  });
  const send = (message) => child.stdin.write(JSON.stringify(message) + '\n');
  const call = (id, method, params) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout waiting for ${method}`)), 30_000);
    pending.set(id, (message) => { clearTimeout(timer); resolve(message); });
    send({ jsonrpc: '2.0', id, method, params });
  });
  try {
    const init = await call(1, 'initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'pack-smoke', version: '1.0.0' } });
    assert.equal(init.result?.serverInfo?.name, '@deva-me/mcp-server');
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    const list = await call(2, 'tools/list', {});
    const names = list.result?.tools?.map((tool) => tool.name) ?? [];
    assert.ok(names.includes('deva_tools_discover'), `tools/list missing deva_tools_discover: ${names.join(',')}`);
    console.log(`Packed package smoke test passed: ${init.result.serverInfo.version}, ${names.length} tools`);
  } finally {
    child.kill();
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
