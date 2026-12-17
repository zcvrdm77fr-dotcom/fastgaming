const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const source = readFileSync(require.resolve('../app.js'), 'utf8');

test('legacy links and short links open the same room during page startup', () => {
  for (const [path, expected] of [
    ['/kortteli/?huone=abc234','/k/#ABC234'],
    ['/k/#ABC234','/k/#ABC234'],
    ['/kortteli/index.html','/k/'],
    ['/k/#abc234','/k/#ABC234']
  ]) {
    const location = new URL(path, 'https://nlimonopoly.space');
    const beforeRender = new Error('stop before rendering the board');
    const browser = {
      URL, location, localStorage: {getItem: () => null},
      sessionStorage: {getItem: () => null},
      window: {
        Kortteli: require('../game.js'),
        history: {replaceState(_state, _title, url) { location.href = url; }}
      },
      document: {
        querySelectorAll: () => [], querySelector(selector) { if (selector.startsWith('meta')) return {content: 'https://example.org'}; throw beforeRender; },
        addEventListener() { throw beforeRender; },
        createElement: () => ({}), head: {prepend() {}}
      }
    };
    assert.throws(() => runInNewContext(source, browser), e => e === beforeRender);
    assert.equal(location.pathname + location.hash, expected);
    assert.equal(location.search, '');
    assert.equal(browser.inviteUrl('ABC234'), 'https://nlimonopoly.space/k/#ABC234');
  }
});
