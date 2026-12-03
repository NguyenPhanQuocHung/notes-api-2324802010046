const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const app = require('../src/app');

test('GET / returns server information', async () => {
  const response = await request(app).get('/');
  assert.equal(response.status, 200);
  assert.ok(response.body.message);
});

test('all /notes routes reject requests without a token', async () => {
  const responses = await Promise.all([
    request(app).get('/notes'),
    request(app).get('/notes/0123456789abcdef01234567'),
    request(app).post('/notes').send({ title: 'No token' }),
    request(app).put('/notes/0123456789abcdef01234567').send({ title: 'No token' }),
    request(app).delete('/notes/0123456789abcdef01234567'),
    request(app).post('/notes/0123456789abcdef01234567/attachment')
  ]);

  assert.deepEqual(responses.map((response) => response.status), Array(6).fill(401));
});

test('login rejects credentials with the wrong data type', async () => {
  const response = await request(app)
    .post('/auth/login')
    .send({ email: { $gt: '' }, password: 'x' });
  assert.equal(response.status, 401);
});

test('responses include Helmet security headers', async () => {
  const response = await request(app).get('/');
  assert.ok(response.headers['x-content-type-options']);
});
