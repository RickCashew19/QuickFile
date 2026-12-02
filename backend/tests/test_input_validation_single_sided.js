/**
 * Regression suite for rules that were enforced only in the browser:
 *  - future birthdate / invalid gender on direct profile API calls
 *  - invalid Philippine phone numbers stored verbatim
 *  - payment references with markup accepted on release
 */
const http = require('http');
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const TEST_ENV_PATH = path.resolve(__dirname, 'test_input_validation_single_sided.env.tmp');
const TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/quickfile_input_validation_single_sided_test';

process.env.NODE_ENV = 'test';
process.env.MONGO_URI = TEST_MONGO_URI;
process.env.ENV_FILE = TEST_ENV_PATH;
process.env.JWT_SECRET = 'quickfile_input_validation_single_sided_secret_32';
process.env.SU_ADMIN_KEY = 'su_key_input_validation_single_sided_test';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.PUBLIC_APP_URL = 'http://localhost:5173';
process.env.BARANGAY_NAME = 'Barangay Single-Sided Validation';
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
    'BARANGAY_NAME=Barangay Single-Sided Validation',
    'CITY_MUNICIPALITY=Malaybalay',
    'PROVINCE=Bukidnon',
  ].join('\n'),
  'utf8'
);

const app = require('../app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { User, CitizenProfile } = require('../src/models');
const { API_PREFIX, ROLES } = require('../src/config/constants');
const { str } = require('../src/validators/fieldValidator');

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

async function run() {
  console.log('=== INPUT VALIDATION (SINGLE-SIDED FIELDS) SUITE ===\n');
  await connectDB();
  await mongoose.connection.dropDatabase();

  const citizen = await User.create({
    email: 'citizen@single-sided.test',
    password_hash: await User.hashPassword('SingleSidedPass@2026'),
    full_name: 'Single Sided Citizen',
    role: ROLES.CITIZEN,
    is_active: true,
  });
  await CitizenProfile.create({
    user_id: citizen._id,
    first_name: 'Single',
    last_name: 'Citizen',
    birthdate: new Date('1995-06-15'),
    gender: 'female',
    civil_status: 'single',
  });

  assert.throws(() => str('<script>x</script>', 'payment_reference', { max: 50, pattern: /^[A-Za-z0-9 _\-/#.]*$/ }), (e) => e.statusCode === 400);
  console.log('  PASS: shared str() rejects markup characters with 400');

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const citizenHeaders = {
    Authorization: `Bearer ${jwt.sign(
      { id: citizen._id.toString(), role: citizen.role },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    )}`,
  };

  try {
    const future = await rawRequest(server, {
      path: `${API_PREFIX}/citizen/profile`,
      method: 'PUT',
      headers: citizenHeaders,
    }, { birthdate: '2099-12-31' });
    assert.strictEqual(future.status, 400, `expected 400, got ${future.status}`);
    console.log('  PASS: profile rejects a future birthdate');

    const gender = await rawRequest(server, {
      path: `${API_PREFIX}/citizen/profile`,
      method: 'PUT',
      headers: citizenHeaders,
    }, { gender: 'alien' });
    assert.strictEqual(gender.status, 400, `expected 400, got ${gender.status}`);
    console.log('  PASS: profile rejects an invalid gender');

    const phone = await rawRequest(server, {
      path: `${API_PREFIX}/citizen/profile`,
      method: 'PUT',
      headers: citizenHeaders,
    }, { contact_number: 'not-a-phone' });
    assert.strictEqual(phone.status, 400, `expected 400, got ${phone.status}`);
    const profileAfter = await CitizenProfile.findOne({ user_id: citizen._id });
    assert.notStrictEqual(profileAfter.contact_number, 'not-a-phone', 'invalid phone must not be stored');
    console.log('  PASS: profile rejects an invalid Philippine phone and does not store it');

    const longName = await rawRequest(server, {
      path: `${API_PREFIX}/citizen/profile`,
      method: 'PUT',
      headers: citizenHeaders,
    }, { first_name: 'A'.repeat(101) });
    assert.strictEqual(longName.status, 400, `expected 400, got ${longName.status}`);
    console.log('  PASS: profile rejects an over-long name');

    const registration = await rawRequest(server, {
      path: `${API_PREFIX}/auth/register`,
      method: 'POST',
    }, {
      email: `badphone-${Date.now()}@test.ph`,
      password: 'StrongPass@2026',
      first_name: 'Bad',
      last_name: 'Phone',
      birthdate: '1990-01-01',
      gender: 'male',
      contact_number: 'not-a-phone',
    });
    assert.strictEqual(registration.status, 400, `expected 400, got ${registration.status}`);
    console.log('  PASS: registration rejects an invalid phone instead of storing it raw');

    const valid = await rawRequest(server, {
      path: `${API_PREFIX}/citizen/profile`,
      method: 'PUT',
      headers: citizenHeaders,
    }, { first_name: 'Updated', contact_number: '09171234567' });
    assert.strictEqual(valid.status, 200, `expected 200, got ${valid.status}`);
    console.log('  PASS: valid profile update still succeeds');

    console.log('\n=== ALL INPUT VALIDATION (SINGLE-SIDED FIELDS) TESTS PASSED ===');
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
