const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const jwt = require('jsonwebtoken');
const Note = require('../src/models/note');
const User = require('../src/models/user');

const storage = require('../src/storage');
const publicUrl = 'https://storage.example.test/storage/v1/object/public/attachments/test.txt';
storage.bucket = () => ({
  async upload() {
    return { error: null };
  },
  getPublicUrl() {
    return { data: { publicUrl } };
  }
});

const jwtSecret = 'test-secret-with-enough-entropy';
const ownerId = 'user-1';
process.env.JWT_SECRET = jwtSecret;
const app = require('../src/app');
const noteId = '0123456789abcdef01234567';
const note = { _id: noteId, title: 'Test note', content: '', tags: [], owner: ownerId };
const users = new Map();
const token = jwt.sign({ sub: ownerId, email: 'owner@example.test' }, jwtSecret);
let server;
let baseUrl;

function castError() {
  const error = new Error('Invalid note id');
  error.name = 'CastError';
  return error;
}

function request(url, options = {}) {
  return fetch(url, {
    ...options,
    headers: {
      authorization: `Bearer ${token}`,
      ...(options.headers ?? {})
    }
  });
}

before(async () => {
  Note.find = (filter) => ({
    sort() {
      assert.deepEqual(filter, { owner: ownerId, tags: 'cloud' });
      return this;
    },
    limit() {
      return Promise.resolve([note]);
    }
  });
  Note.findOne = async ({ _id, owner }) => {
    if (!/^[a-f\d]{24}$/i.test(_id)) throw castError();
    return _id === noteId && owner === ownerId ? note : null;
  };
  Note.create = async (data) => {
    if (typeof data.title !== 'string' || !data.title.trim()) {
      const error = new Error('Title is required');
      error.name = 'ValidationError';
      throw error;
    }
    return { ...data, _id: noteId };
  };
  Note.findOneAndUpdate = async ({ _id, owner }, data) => {
    if (!/^[a-f\d]{24}$/i.test(_id)) throw castError();
    if (!data.title.trim()) {
      const error = new Error('Title is required');
      error.name = 'ValidationError';
      throw error;
    }
    return _id === noteId && owner === ownerId ? { ...note, ...data } : null;
  };
  Note.findOneAndDelete = async ({ _id, owner }) => {
    if (!/^[a-f\d]{24}$/i.test(_id)) throw castError();
    return _id === noteId && owner === ownerId ? note : null;
  };
  note.save = async () => {};

  User.exists = async ({ email }) => users.has(email);
  User.create = async (data) => {
    const user = { ...data, _id: `user-${users.size + 1}` };
    users.set(user.email, user);
    return user;
  };
  User.findOne = async ({ email }) => users.get(email) ?? null;

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test('auth registration and login validate credentials and issue a token', async () => {
  const invalid = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: { $gt: '' }, password: 'password123' })
  });
  assert.equal(invalid.status, 400);

  const registered = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'Student@Example.test', password: 'password123' })
  });
  assert.equal(registered.status, 201);
  assert.equal((await registered.json()).email, 'student@example.test');
  assert.notEqual(users.get('student@example.test').passwordHash, 'password123');

  const duplicate = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'student@example.test', password: 'password123' })
  });
  assert.equal(duplicate.status, 409);

  const loggedIn = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'STUDENT@example.test', password: 'password123' })
  });
  assert.equal(loggedIn.status, 200);
  assert.equal(jwt.verify((await loggedIn.json()).token, jwtSecret).email, 'student@example.test');

  const invalidLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: { $gt: '' }, password: 'x' })
  });
  assert.equal(invalidLogin.status, 401);
});

test('notes endpoints require auth and restrict all access to the owner', async () => {
  assert.equal((await fetch(`${baseUrl}/notes`)).status, 401);

  const created = await request(`${baseUrl}/notes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Test note' })
  });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).owner, ownerId);

  const list = await request(`${baseUrl}/notes?tag=cloud`);
  assert.equal(list.status, 200);
  assert.equal((await list.json())[0].title, note.title);
  assert.equal((await request(`${baseUrl}/notes/${noteId}`)).status, 200);

  const anotherUsersToken = jwt.sign({ sub: 'user-2' }, jwtSecret);
  assert.equal((await request(`${baseUrl}/notes/${noteId}`, {
    headers: { authorization: `Bearer ${anotherUsersToken}` }
  })).status, 404);

  assert.equal((await request(`${baseUrl}/notes/not-an-id`)).status, 400);
  assert.equal((await request(`${baseUrl}/notes/111111111111111111111111`)).status, 404);
  assert.equal((await request(`${baseUrl}/notes/missing`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Test note' })
  })).status, 400);
  assert.equal((await request(`${baseUrl}/notes/111111111111111111111111`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Test note' })
  })).status, 404);
  assert.equal((await request(`${baseUrl}/notes/${noteId}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Updated note' })
  })).status, 200);
  assert.equal((await request(`${baseUrl}/notes/${noteId}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({})
  })).status, 400);
  assert.equal((await request(`${baseUrl}/notes/not-an-id`, { method: 'DELETE' })).status, 400);
  assert.equal((await request(`${baseUrl}/notes/111111111111111111111111`, {
    method: 'DELETE'
  })).status, 404);

  assert.equal((await request(`${baseUrl}/notes/${noteId}/attachment`, {
    method: 'POST'
  })).status, 400);
  const missingNoteForm = new FormData();
  missingNoteForm.append('file', new Blob(['orphan'], { type: 'text/plain' }), 'orphan.txt');
  assert.equal((await request(`${baseUrl}/notes/111111111111111111111111/attachment`, {
    method: 'POST',
    body: missingNoteForm
  })).status, 404);

  const oversizedForm = new FormData();
  oversizedForm.append(
    'file',
    new Blob([Buffer.alloc(2 * 1024 * 1024 + 1)], { type: 'application/octet-stream' }),
    'too-large.bin'
  );
  assert.equal((await request(`${baseUrl}/notes/${noteId}/attachment`, {
    method: 'POST',
    body: oversizedForm
  })).status, 400);

  const invalid = await request(`${baseUrl}/notes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(invalid.status, 400);

  const form = new FormData();
  form.append('file', new Blob(['attachment test'], { type: 'text/plain' }), 'test.txt');
  const uploaded = await request(`${baseUrl}/notes/${noteId}/attachment`, {
    method: 'POST',
    body: form
  });
  assert.equal(uploaded.status, 200);
  assert.equal((await uploaded.json()).attachmentUrl, publicUrl);

  const deleted = await request(`${baseUrl}/notes/${noteId}`, { method: 'DELETE' });
  assert.equal(deleted.status, 204);
  assert.equal(await deleted.text(), '');
});

test('malformed JSON returns 400', async () => {
  const response = await request(`${baseUrl}/notes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{'
  });
  assert.equal(response.status, 400);
});

test('auth endpoints are rate limited after 20 requests per IP', async () => {
  const statuses = [];
  for (let index = 0; index < 25; index += 1) {
    const response = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '198.51.100.23'
      },
      body: JSON.stringify({ email: 'a@b.cc', password: 'wrongpass' })
    });
    statuses.push(response.status);
  }
  assert.deepEqual(statuses.slice(0, 20), Array(20).fill(401));
  assert.deepEqual(statuses.slice(20), Array(5).fill(429));
});
