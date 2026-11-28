import test from 'node:test';
import assert from 'node:assert/strict';

import {
  defaultPortalFeatures,
  getEnabledResidentRoutes,
  isResidentFeatureEnabled,
  normalizePortalFeatures,
} from './portalFeatures.js';

test('all portal modules remain enabled when existing configuration has no feature flags', () => {
  assert.deepEqual(normalizePortalFeatures(), defaultPortalFeatures);
});

test('feature configuration controls resident routes and defaults missing flags to enabled', () => {
  const features = normalizePortalFeatures({ calendar: false, apps: false });

  assert.equal(isResidentFeatureEnabled('/cronograma', features), false);
  assert.equal(isResidentFeatureEnabled('/apps', features), false);
  assert.equal(isResidentFeatureEnabled('/contatos', features), true);
  assert.equal(isResidentFeatureEnabled('/perfil', features), true);
  assert.deepEqual(getEnabledResidentRoutes(features), [
    '/inicio',
    '/horarios',
    '/contatos',
    '/sugestoes',
  ]);
});

test('invalid feature values do not disable modules accidentally', () => {
  const features = normalizePortalFeatures({ home: undefined, schedules: false });

  assert.equal(features.home, true);
  assert.equal(features.schedules, false);
});
