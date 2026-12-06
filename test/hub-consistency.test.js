'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { server } = require('../hub/server');

let port;
before(async () => {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      port = server.address().port;
      resolve();
    });
  });
});

after(async () => {
  if (server.listening) await new Promise((resolve) => server.close(resolve));
});

function get(urlPath) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: urlPath }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, json: JSON.parse(Buffer.concat(chunks).toString('utf8')) }); }
        catch (err) { reject(err); }
      });
    }).on('error', reject);
  });
}

test('legacy skill folders are recognized as compatibility aliases to real canonical skills', async () => {
  const response = await get('/api/v1/skills');
  assert.equal(response.status, 200);
  const aliases = response.json.skills.filter((skill) => /^skill_(debug|design|ideation|implementation|packaging|planning)$/.test(skill.id));
  assert.equal(aliases.length, 6);
  for (const alias of aliases) {
    assert.equal(alias.hasSkillMd, true, alias.id);
    assert.equal(alias.legacy, true, alias.id);
    assert.equal(alias.aliasStub, true, alias.id);
  }
});

test('consistency checks describe the public workflow and skill package layout as healthy', async () => {
  const response = await get('/api/v1/consistency');
  assert.equal(response.status, 200);
  const checks = Object.fromEntries(response.json.checks.map((check) => [check.id, check]));

  assert.equal(checks['root-commands'].level, 'ok');
  assert.match(checks['root-commands'].label, /canonical APC workflows are in \.agents\/workflows/);
  assert.equal(checks['root-skills'].level, 'ok');
  assert.match(checks['root-skills'].label, /Codex package skill\(s\): audio-plugin-coder/);
  assert.match(checks['root-skills'].label, /APC workflow skills: \.agents\/skills/);
  assert.equal(checks['legacy-skills'].level, 'ok');
  assert.match(checks['legacy-skills'].label, /compatibility aliases to canonical skills/);
});
