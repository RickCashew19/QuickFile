/**
 * Regression suite for list-query validation:
 *  - Admin All Records must reject array/object params with 400 (was a 500).
 *  - Admin Reports must ignore internal parameters (isExport/maxRows/actorUser)
 *    supplied by the caller instead of mass-assigning them into the service.
 *  - The shared validator rejects malformed pagination, dates, search and ids.
 */
const http = require('http');
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const TEST_ENV_PATH = path.resolve(__dirname, 'test_input_validation_query.env.tmp');
const TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/quickfile_input_validation_query_test';

process.env.NODE_ENV = 'test';
process.env.MONGO_URI = TEST_MONGO_URI;
process.env.ENV_FILE = TEST_ENV_PATH;
process.env.JWT_SECRET = 'quickfile_input_validation_query_jwt_secret_32';
process.env.SU_ADMIN_KEY = 'su_key_input_validation_query_test';
process.env.FRONTEND_URL = 'http://localhost:5173';
process.env.PUBLIC_APP_URL = 'http://localhost:5173';
process.env.BARANGAY_NAME = 'Barangay Query Validation';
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
    'BARANGAY_NAME=Barangay Query Validation',
    'CITY_MUNICIPALITY=Malaybalay',
    'PROVINCE=Bukidnon',
  ].join('\n'),
  'utf8'
);

const app = require('../app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { User } = require('../src/models');
const { API_PREFIX, ROLES } = require('../src/config/constants');
const { validateListQuery } = require('../src/middlewares/validateListQuery.middleware');

function rawRequest(server, options) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: server.address().port,
        path: options.path,
        method: options.method || 'GET',
        headers: options.headers || {},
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
    req.end();
  });
}

function expectValidationError(query, label) {
  assert.throws(
    () => validateListQuery(query),
    (err) => err.statusCode === 400,
    `${label} must be rejected with 400`
  );
}

async function run() {
  console.log('=== INPUT VALIDATION (LIST QUERY) SUITE ===\n');
  await connectDB();
  await mongoose.connection.dropDatabase();

  const admin = await User.create({
    email: 'admin@query-validation.test',
    password_hash: await User.hashPassword('QueryValidationPass@2026'),
    full_name: 'Query Validation Admin',
    role: ROLES.ADMIN,
    is_active: true,
  });

  // Unit checks of the shared validator.
  expectValidationError({ search: ['a', 'b'] }, 'array search param');
  expectValidationError({ search: { value: 'a' } }, 'object search param');
  expectValidationError({ search: 'x'.repeat(101) }, 'search over 100 characters');
  expectValidationError({ page: '-1' }, 'negative page');
  expectValidationError({ limit: '1.5' }, 'decimal limit');
  expectValidationError({ from: '2030-01-01', to: '2020-01-01' }, 'inverted date range');
  expectValidationError({ document_type_id: 'not-an-object-id' }, 'malformed document_type_id');
  assert.strictEqual(validateListQuery({ search: 'ok', page: '2' }).search, 'ok');
  console.log('  PASS: shared validateListQuery rejects malformed params');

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
    // 1. Array query param used to reach search.trim() and crash with 500.
    const records = await rawRequest(server, {
      path: `${API_PREFIX}/admin/records?search[]=a&search[]=b`,
      headers: adminHeaders,
    });
    assert.strictEqual(records.status, 400, `expected 400, got ${records.status}`);
    console.log('  PASS: GET /admin/records rejects array search params with 400');

    const longSearch = await rawRequest(server, {
      path: `${API_PREFIX}/admin/records?search=${'x'.repeat(101)}`,
      headers: adminHeaders,
    });
    assert.strictEqual(longSearch.status, 400);
    console.log('  PASS: GET /admin/records rejects over-long search with 400');

    // 2. Internal report params must not be caller-controlled.
    // Scalar internal params are ignored by the controller whitelist.
    const reports = await rawRequest(server, {
      path: `${API_PREFIX}/admin/reports?from=2026-01-01&to=2026-01-31&isExport=true&maxRows=999999`,
      headers: adminHeaders,
    });
    assert.strictEqual(reports.status, 200, `expected 200, got ${reports.status}`);
    const reportData = reports.data.data;
    assert.strictEqual(reportData.transactions.max_rows, 5000, 'maxRows must not be caller-controlled');
    assert.strictEqual(reportData.signatories.prepared_by, 'Authorized Officer');
    console.log('  PASS: GET /admin/reports ignores isExport/maxRows from query');

    // A nested actorUser object is rejected outright (no mass assignment).
    const forgedActor = await rawRequest(server, {
      path: `${API_PREFIX}/admin/reports?from=2026-01-01&to=2026-01-31&actorUser[full_name]=Hacker`,
      headers: adminHeaders,
    });
    assert.strictEqual(forgedActor.status, 400, `expected 400, got ${forgedActor.status}`);
    console.log('  PASS: GET /admin/reports rejects nested actorUser with 400');

    // A normal report request still succeeds.
    const plainReports = await rawRequest(server, {
      path: `${API_PREFIX}/admin/reports?from=2026-01-01&to=2026-01-31`,
      headers: adminHeaders,
    });
    assert.strictEqual(plainReports.status, 200);
    console.log('  PASS: normal admin reports request still works');

    console.log('\n=== ALL INPUT VALIDATION (LIST QUERY) TESTS PASSED ===');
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
