const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const Note = require('../src/models/note');

const app = require('../src/app');
const noteId = '0123456789abcdef01234567';
const note = { _id: noteId, title: 'Test note', content: '', tags: [] };
let server;
let baseUrl;

before(async () => {
  Note.find = () => ({
    sort() {
      return this;
    },
    limit() {
      return Promise.resolve([note]);
    }
  });
  Note.findById = async (id) => id === noteId ? note : null;
  Note.create = async (data) => {
    if (!data.title) {
      const error = new Error('Title is required');
      error.name = 'ValidationError';
      throw error;
    }
    return { ...data, _id: noteId };
  };
  Note.findByIdAndUpdate = async (id) => id === noteId ? note : null;
  Note.findByIdAndDelete = async (id) => id === noteId ? note : null;

  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test('notes endpoints return expected CRUD and error statuses', async () => {
  const created = await fetch(`${baseUrl}/notes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Test note' })
  });
  assert.equal(created.status, 201);

  assert.equal((await fetch(`${baseUrl}/notes?tag=cloud`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/notes/${noteId}`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/notes/missing`)).status, 404);
  assert.equal((await fetch(`${baseUrl}/notes/missing`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Test note' })
  })).status, 404);
  assert.equal((await fetch(`${baseUrl}/notes/${noteId}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Updated note' })
  })).status, 200);
  assert.equal((await fetch(`${baseUrl}/notes/missing`, { method: 'DELETE' })).status, 404);
  assert.equal((await fetch(`${baseUrl}/notes/${noteId}/attachment`, {
    method: 'POST'
  })).status, 400);

  const invalid = await fetch(`${baseUrl}/notes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(invalid.status, 400);

  const deleted = await fetch(`${baseUrl}/notes/${noteId}`, { method: 'DELETE' });
  assert.equal(deleted.status, 204);
  assert.equal(await deleted.text(), '');
});
