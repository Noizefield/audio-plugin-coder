'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const https = require('node:https');
const { EventEmitter } = require('node:events');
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

test('dependency report marks only the exact tested Visage commit compatible and does not check upstream implicitly', async () => {
  const response = await get('/api/v1/dependencies');
  assert.equal(response.status, 200);
  assert.equal(response.json.checkedAt, null, 'opening the local report does not make a release request');
  assert.equal(response.json.dependencies.length, 4, 'all Git submodules are inventoried');

  const visage = response.json.dependencies.find((dependency) => dependency.path === '_tools/visage');
  assert.ok(visage, 'Visage is listed');
  assert.equal(visage.installed.commit, '5754ff8184cd0ba47a6f0a54a5f4a71974301036');
  assert.equal(visage.compatibility.state, 'VERIFIED');
  assert.equal(visage.compatibility.evidence.length, 3);
  assert.equal(visage.upstream.state, 'NOT_CHECKED');

  for (const path of ['_tools/JUCE', '_tools/pluginval']) {
    const dependency = response.json.dependencies.find((item) => item.path === path);
    assert.ok(dependency, path + ' is listed');
    assert.equal(dependency.compatibility.state, 'VERIFIED', path + ' matches a tested pin');
    assert.equal(dependency.upstream.state, 'NOT_CHECKED', path + ' is not queried on page load');
  }

  const clap = response.json.dependencies.find((dependency) => dependency.path === '_tools/clap-juce-extensions');
  assert.ok(clap, 'CLAP JUCE extensions are listed');
  assert.equal(clap.compatibility.state, 'UNVERIFIED', 'CLAP build coverage has not been recorded');
  assert.equal(clap.upstream.state, 'NOT_CHECKED', 'CLAP release is not queried on page load');
});

test('tools endpoint stays available when local version probes cannot launch', async () => {
  const response = await get('/api/v1/tools');
  assert.equal(response.status, 200);
  assert.equal(typeof response.json.visage.present, 'boolean');
  assert.equal(typeof response.json.pluginval.present, 'boolean');
  assert.ok(Object.prototype.hasOwnProperty.call(response.json.toolchain, 'python'));
  assert.ok(Object.prototype.hasOwnProperty.call(response.json.toolchain, 'cmake'));
});

test('explicit upstream refresh distinguishes current, available, ahead and diverged pins, then caches results', async () => {
  const originalGet = https.get;
  let requests = 0;
  const comparisonStates = {
    'VitalAudio/visage': 'identical',
    'juce-framework/JUCE': 'behind',
    'Tracktion/pluginval': 'ahead',
    'free-audio/clap-juce-extensions': 'diverged',
  };
  https.get = (options, callback) => {
    requests += 1;
    const req = new EventEmitter();
    req.destroy = () => {};
    process.nextTick(() => {
      const releaseRequest = options.path.endsWith('/releases/latest');
      const compareMatch = options.path.match(/^\/repos\/([^/]+\/[^/]+)\/compare\//);
      const response = new EventEmitter();
      response.statusCode = 200;
      callback(response);
      response.emit('data', Buffer.from(JSON.stringify(releaseRequest
        ? { tag_name: 'v99.0.0', html_url: 'https://github.com/example/dependency/releases/tag/v99.0.0' }
        : { status: comparisonStates[compareMatch && compareMatch[1]] || 'ahead', ahead_by: 1 })));
      response.emit('end');
    });
    return req;
  };
  try {
    const refreshed = await get('/api/v1/dependencies?refresh=1');
    assert.equal(refreshed.status, 200);
    assert.equal(requests, 8, 'one release lookup and one pin comparison per GitHub submodule');
    assert.ok(refreshed.json.checkedAt);
    const expectedStates = {
      '_tools/visage': 'CURRENT',
      '_tools/JUCE': 'LOCAL_AHEAD',
      '_tools/pluginval': 'UPDATE_AVAILABLE',
      '_tools/clap-juce-extensions': 'DIVERGED',
    };
    for (const dependency of refreshed.json.dependencies) {
      assert.equal(dependency.upstream.state, expectedStates[dependency.path], dependency.path);
      assert.equal(dependency.upstream.tag, 'v99.0.0', dependency.path);
    }

    const cached = await get('/api/v1/dependencies');
    assert.equal(cached.status, 200);
    assert.equal(requests, 8, 'the cached report avoids another network check');
    assert.equal(cached.json.checkedAt, refreshed.json.checkedAt);
    assert.equal(cached.json.dependencies[0].upstream.state, 'CURRENT');
  } finally {
    https.get = originalGet;
  }
});
