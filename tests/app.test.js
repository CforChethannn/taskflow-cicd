const request = require('supertest');
const app = require('../src/app');

beforeEach(() => app.resetStore());

describe('GET /health', () => {
  it('reports status, version and build', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok' });
    expect(res.body).toHaveProperty('version');
    expect(res.body).toHaveProperty('build');
    expect(typeof res.body.uptime).toBe('number');
  });
});

describe('POST /api/tasks', () => {
  it('creates a task with defaults', async () => {
    const res = await request(app).post('/api/tasks').send({ title: '  Write docs  ' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 1, title: 'Write docs', type: 'task', status: 'todo' });
  });

  it('creates a bug', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'Login fails', type: 'bug' });
    expect(res.status).toBe(201);
    expect(res.body.type).toBe('bug');
  });

  it.each([
    [{}],
    [{ title: '   ' }],
    [{ title: 42 }],
    [{ title: 'x'.repeat(201) }],
    [{ title: 'ok', type: 'epic' }],
  ])('rejects invalid payload %j', async (payload) => {
    const res = await request(app).post('/api/tasks').send(payload);
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
  });

  it('rejects malformed JSON', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Content-Type', 'application/json')
      .send('{"title":');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/json/i);
  });
});

describe('GET /api/tasks', () => {
  it('returns an empty list initially', async () => {
    const res = await request(app).get('/api/tasks');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('filters by status', async () => {
    await request(app).post('/api/tasks').send({ title: 'One' });
    await request(app).post('/api/tasks').send({ title: 'Two' });
    await request(app).patch('/api/tasks/2').send({ status: 'done' });

    const done = await request(app).get('/api/tasks').query({ status: 'done' });
    expect(done.body).toHaveLength(1);
    expect(done.body[0].title).toBe('Two');

    const all = await request(app).get('/api/tasks');
    expect(all.body).toHaveLength(2);
  });

  it('rejects an unknown status filter', async () => {
    const res = await request(app).get('/api/tasks').query({ status: 'blocked' });
    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/tasks/:id', () => {
  beforeEach(() => request(app).post('/api/tasks').send({ title: 'Original' }));

  it('updates status, title and type', async () => {
    const res = await request(app)
      .patch('/api/tasks/1')
      .send({ status: 'in-progress', title: 'Renamed', type: 'bug' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'in-progress', title: 'Renamed', type: 'bug' });
  });

  it('rejects invalid values', async () => {
    expect((await request(app).patch('/api/tasks/1').send({ status: 'nope' })).status).toBe(400);
    expect((await request(app).patch('/api/tasks/1').send({ title: '' })).status).toBe(400);
    expect((await request(app).patch('/api/tasks/1').send({ type: 'epic' })).status).toBe(400);
  });

  it('returns 404 for a missing task', async () => {
    const res = await request(app).patch('/api/tasks/99').send({ status: 'done' });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/tasks/:id', () => {
  it('removes a task', async () => {
    await request(app).post('/api/tasks').send({ title: 'Temporary' });
    const res = await request(app).delete('/api/tasks/1');
    expect(res.status).toBe(204);
    const list = await request(app).get('/api/tasks');
    expect(list.body).toEqual([]);
  });

  it('returns 404 for a missing task', async () => {
    const res = await request(app).delete('/api/tasks/5');
    expect(res.status).toBe(404);
  });
});

describe('routing', () => {
  it('returns JSON 404 for unknown API routes', async () => {
    const res = await request(app).get('/api/unknown');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'not found' });
  });

  it('serves the UI at /', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
  });
});
