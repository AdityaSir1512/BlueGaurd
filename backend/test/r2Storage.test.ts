import assert from 'node:assert/strict';
import test from 'node:test';
import { getR2Config, getUploadStorageMode } from '../src/services/r2Storage';

const validEnvironment = {
  R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  R2_ACCESS_KEY_ID: 'access-key',
  R2_SECRET_ACCESS_KEY: 'secret-key',
  R2_BUCKET_NAME: 'blueguard-evidence',
  R2_PUBLIC_BASE_URL: 'https://images.example.test'
};

test('R2 storage is optional outside production when no settings are provided', () => {
  assert.equal(getR2Config({}), undefined);
  assert.equal(getUploadStorageMode({}), 'local');
});

test('production never falls back to local image storage', () => {
  assert.equal(getUploadStorageMode({ NODE_ENV: 'production' }), 'r2');
});

test('partial R2 settings are rejected instead of silently using local storage', () => {
  assert.throws(
    () => getR2Config({ R2_ACCOUNT_ID: 'account-id' }),
    /Missing required R2 settings/
  );
  assert.equal(getUploadStorageMode({ R2_ACCOUNT_ID: 'account-id' }), 'r2');
});

test('R2 public image URL must use HTTPS and cannot embed credentials', () => {
  assert.throws(
    () => getR2Config({ ...validEnvironment, R2_PUBLIC_BASE_URL: 'http://images.example.test' }),
    /must be an HTTPS URL/
  );
  assert.throws(
    () => getR2Config({ ...validEnvironment, R2_PUBLIC_BASE_URL: 'https://user:pass@example.test' }),
    /must be an HTTPS URL/
  );
});

test('R2 account ID must be a Cloudflare account identifier', () => {
  assert.throws(
    () => getR2Config({ ...validEnvironment, R2_ACCOUNT_ID: 'not-an-account-id' }),
    /32-character Cloudflare account ID/
  );
});
