import assert from 'node:assert/strict';
import test from 'node:test';
import { formatCurrencyPrice, getDisplayUrl, isHomepageUrl } from './format.ts';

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

test('isHomepageUrl flags bare domain URLs and allows sale or category paths', () => {
  assert.equal(isHomepageUrl('https://pk.khaadi.com'), true);
  assert.equal(isHomepageUrl('https://pk.khaadi.com/'), true);
  assert.equal(isHomepageUrl('https://pk.khaadi.com/#sale'), true);
  assert.equal(isHomepageUrl('https://www.bareeze.com/sale'), false);
  assert.equal(isHomepageUrl('https://pk.khaadi.com/collections/lawn'), false);
  assert.equal(isHomepageUrl(''), false);
  assert.equal(isHomepageUrl('not-a-url'), false);
});

test('formatCurrencyPrice keeps PKR formatted directly as Rs. without approx. conversion', () => {
  assert.equal(
    formatCurrencyPrice(4500, 'PKR', {
      enabled: true,
      rates: { USD: 280, GBP: 355 },
    }),
    'Rs. 4,500'
  );
  assert.equal(formatCurrencyPrice(4500, 'PKR'), 'PKR 4,500');
});
