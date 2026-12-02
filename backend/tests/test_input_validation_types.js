/**
 * Regression suite for string/password input validation:
 *  - non-string fields used to reach .trim()/.toUpperCase() and crash with 500
 *  - registration used to accept denylisted passwords and unbounded names
 *  - staff create and document-type create had the same untyped-field crash
 */
const http = require('http');
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const TEST_ENV_PATH = path.resolve(__dirname, 'test_input_validation_types.env.tmp');
const TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/quickfile_input_validation_types_test';

process.env.NODE_ENV = 'test';
process.env.MONGO_URI = TEST_MONGO_URI;
process.env.ENV_FILE = TEST_ENV_PATH;
process.env.JWT_SECRET = 'quickfile_input_validation_types_jwt_secret_32';
process.env.SU_ADMIN_KEY = 'su_key_input_validation_types_test';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.PUBLIC_APP_URL = 'http://localhost:5173';
process.env.BARANGAY_NAME = 'Barangay Type Validation';
process.env.CITY_MUNICIPALITY = 'Malaybalay';
process.env.PROVINCE = 'Bukidnon';
process.env.APP_TIMEZONE_OFFSET_MINUTES = '480';

fs.writeFileSync(
  TEST_ENV_PATH,
  [
    'PORT=5000',
    'NODE_ENV=test',
    `MONGO_URI=${TEST_MONGO_URI}`,
    `JWT_SECRET=${process.env.JWT_SECRET}`,
    `SU_ADMIN_KEY=${process.env.SU_ADMIN_KEY}`,
    'FRONTEND_URL=http://localhost:5173',
    'PUBLIC_APP_URL=http://localhost:5173',
    'BARANGAY_NAME=Barangay Type Validation',
    'CITY_MUNICIPALITY=Malaybalay',
    'PROVINCE=Bukidnon',
  ].join('\n'),
  'utf8'
);

const app = require('../app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { User } = require('../src/models');
const { API_PREFIX, ROLES } = require('../src/config/constants');

function rawRequest(server, options, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const headers = { ...(options.headers || {}) };
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: server.address().port,
        path: options.path,
        method: options.method || 'GET',
        headers,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let parsed = data;
          try {
            parsed = JSON.parse(data);
          } catch {}
          resolve({ status: res.statusCode, data: parsed });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

const registration = (overrides = {}) => ({
  email: `reg-${Date.now()}-${Math.random().toString(16).slice(2)}@test.ph`,
  password: 'StrongPass@2026',
  first_name: 'Juan',
  last_name: 'Dela Cruz',
  birthdate: '1990-01-01',
  gender: 'male',
  ...overrides,
});

async function run() {
  console.log('=== INPUT VALIDATION (TYPES & PASSWORD) SUITE ===\n');
  await connectDB();
  await mongoose.connection.dropDatabase();

  const admin = await User.create({
    email: 'admin@type-validation.test',
    password_hash: await User.hashPassword('TypeValidationPass@2026'),
    full_name: 'Type Validation Admin',
    role: ROLES.ADMIN,
    is_active: true,
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const adminHeaders = {
    Authorization: `Bearer ${jwt.sign(
      { id: admin._id.toString(), role: admin.role },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    )}`,
  };

  try {
    // 1. Non-string optional field used to throw TypeError -> 500.
    const nonString = await rawRequest(server, {
      path: `${API_PREFIX}/auth/register`,
      method: 'POST',
    }, registration({ middle_name: { not: 'a string' } }));
    assert.strictEqual(nonString.status, 400, `expected 400, got ${nonString.status}`);
    console.log('  PASS: register rejects non-string middle_name with 400');

    // 2. Denylisted password used to pass registration.
    const weak = await rawRequest(server, {
      path: `${API_PREFIX}/auth/register`,
      method: 'POST',
    }, registration({ password: 'password123' }));
    assert.strictEqual(weak.status, 400, `expected 400, got ${weak.status}`);
    console.log('  PASS: register rejects denylisted password123');

    // 3. Name length used to be unbounded.
    const longName = await rawRequest(server, {
      path: `${API_PREFIX}/auth/register`,
      method: 'POST',
    }, registration({ first_name: 'A'.repeat(101) }));
    assert.strictEqual(longName.status, 400, `expected 400, got ${longName.status}`);
    console.log('  PASS: register rejects over-long first_name');

    // 4. Control: a valid registration still succeeds.
    const valid = await rawRequest(server, {
      path: `${API_PREFIX}/auth/register`,
      method: 'POST',
    }, registration());
    assert.strictEqual(valid.status, 201, `expected 201, got ${valid.status}`);
    console.log('  PASS: valid registration still returns 201');

    // 5. Admin staff create: non-string position used to crash with 500.
    const staff = await rawRequest(server, {
      path: `${API_PREFIX}/admin/staff`,
      method: 'POST',
      headers: adminHeaders,
    }, {
      email: 'staff@type-validation.test',
      password: 'StrongStaff@2026',
      full_name: 'Testing Staff',
      phone: '09171234567',
      position: 123,
    });
    assert.strictEqual(staff.status, 400, `expected 400, got ${staff.status}`);
    console.log('  PASS: admin staff create rejects non-string position with 400');

    // 6. Doc-type create: non-string name used to crash with 500.
    const docType = await rawRequest(server, {
      path: `${API_PREFIX}/admin/document-types`,
      method: 'POST',
      headers: adminHeaders,
    }, { name: 123, code: 'BADTYPE', fee: 0, processing_days: 1 });
    assert.strictEqual(docType.status, 400, `expected 400, got ${docType.status}`);
    console.log('  PASS: document-type create rejects non-string name with 400');

    // 7. Control: valid document type still succeeds.
    const validDocType = await rawRequest(server, {
      path: `${API_PREFIX}/admin/document-types`,
      method: 'POST',
      headers: adminHeaders,
    }, { name: 'Valid Clearance', code: 'VALIDCLR', fee: 50, processing_days: 1 });
    assert.strictEqual(validDocType.status, 201, `expected 201, got ${validDocType.status}`);
    console.log('  PASS: valid document-type create still returns 201');

    console.log('\n=== ALL INPUT VALIDATION (TYPES & PASSWORD) TESTS PASSED ===');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
    if (fs.existsSync(TEST_ENV_PATH)) fs.unlinkSync(TEST_ENV_PATH);
  }
}

run().catch((err) => {
  console.error('TEST SUITE FAILED:', err && err.message);
  process.exitCode = 1;
});
