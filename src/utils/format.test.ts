import assert from 'node:assert/strict';
import test from 'node:test';
import { getDisplayUrl } from './format.ts';

test('getDisplayUrl rewrites Bareeze Ginkgo Retail product URL onto bareeze.com origin', () => {
  assert.equal(
    getDisplayUrl('https://www.bareeze.com/sale', 'https://bareeze.ginkgoretail.net/rain-fern'),
    'https://www.bareeze.com/rain-fern'
  );
});

test('getDisplayUrl returns same-host Khaadi URL unchanged', () => {
  assert.equal(
    getDisplayUrl('https://pk.khaadi.com/sale', 'https://pk.khaadi.com/lawn-3pc.html?color=red'),
    'https://pk.khaadi.com/lawn-3pc.html?color=red'
  );
});

test('getDisplayUrl falls back to competitor page URL for invalid or non-https product URLs', () => {
  assert.equal(
    getDisplayUrl('https://www.bareeze.com/sale', 'not-a-valid-url'),
    'https://www.bareeze.com/sale'
  );
  assert.equal(
    getDisplayUrl('https://www.bareeze.com/sale', 'http://bareeze.ginkgoretail.net/rain-fern'),
    'https://www.bareeze.com/sale'
  );
  assert.equal(
    getDisplayUrl('invalid-competitor-url', 'https://www.bareeze.com/rain-fern'),
    null
  );
});

test('getDisplayUrl handles ginkgoretail.net URL with no path without returning ginkgoretail.net', () => {
  assert.equal(
    getDisplayUrl('https://www.bareeze.com/sale', 'https://bareeze.ginkgoretail.net'),
    'https://www.bareeze.com/sale'
  );
  assert.equal(
    getDisplayUrl('https://www.bareeze.com/sale', 'https://bareeze.ginkgoretail.net/'),
    'https://www.bareeze.com/sale'
  );
  assert.equal(
    getDisplayUrl('https://bareeze.ginkgoretail.net/sale', 'https://bareeze.ginkgoretail.net/rain-fern'),
    null
  );
});
