const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 3000;
const APP_VERSION = process.env.APP_VERSION || '1.0.0';
const BUILD_NUMBER = process.env.BUILD_NUMBER || 'local';

const STATUSES = ['todo', 'in-progress', 'done'];
const TYPES = ['task', 'bug'];
const MAX_TITLE = 200;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

let tasks = [];
let nextId = 1;

app.resetStore = () => {
  tasks = [];
  nextId = 1;
};

const parseTitle = (value) => {
  if (typeof value !== 'string') return null;
  const title = value.trim();
  return title && title.length <= MAX_TITLE ? title : null;
};

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    version: APP_VERSION,
    build: BUILD_NUMBER,
    uptime: Math.round(process.uptime()),
  });
});

app.get('/api/tasks', (req, res) => {
  const { status } = req.query;
  if (status !== undefined && !STATUSES.includes(status)) {
    return res.status(400).json({ error: `status must be one of: ${STATUSES.join(', ')}` });
  }
  res.json(status ? tasks.filter((t) => t.status === status) : tasks);
});

app.post('/api/tasks', (req, res) => {
  const { title, type = 'task' } = req.body || {};
  const cleanTitle = parseTitle(title);

  if (!cleanTitle) {
    return res.status(400).json({ error: `title is required (1-${MAX_TITLE} characters)` });
  }
  if (!TYPES.includes(type)) {
    return res.status(400).json({ error: `type must be one of: ${TYPES.join(', ')}` });
  }

  const task = {
    id: nextId++,
    title: cleanTitle,
    type,
    status: 'todo',
    createdAt: new Date().toISOString(),
  };
  tasks.push(task);
  res.status(201).json(task);
});

app.patch('/api/tasks/:id', (req, res) => {
  const task = tasks.find((t) => t.id === Number(req.params.id));
  if (!task) return res.status(404).json({ error: 'task not found' });

  const { title, status, type } = req.body || {};

  if (title !== undefined) {
    const cleanTitle = parseTitle(title);
    if (!cleanTitle) {
      return res.status(400).json({ error: `title must be 1-${MAX_TITLE} characters` });
    }
    task.title = cleanTitle;
  }
  if (status !== undefined) {
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${STATUSES.join(', ')}` });
    }
    task.status = status;
  }
  if (type !== undefined) {
    if (!TYPES.includes(type)) {
      return res.status(400).json({ error: `type must be one of: ${TYPES.join(', ')}` });
    }
    task.type = type;
  }

  res.json(task);
});

app.delete('/api/tasks/:id', (req, res) => {
  const index = tasks.findIndex((t) => t.id === Number(req.params.id));
  if (index === -1) return res.status(404).json({ error: 'task not found' });
  tasks.splice(index, 1);
  res.status(204).end();
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'not found' });
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'invalid JSON body' });
  }
  console.error(err);
  res.status(500).json({ error: 'internal server error' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`taskflow ${APP_VERSION} (build ${BUILD_NUMBER}) listening on ${PORT}`);
  });
}

module.exports = app;
