(() => {
  const STATUS_LABELS = { todo: 'To do', 'in-progress': 'Active', done: 'Done' };

  const els = {
    form: document.getElementById('task-form'),
    title: document.getElementById('task-title'),
    type: document.getElementById('task-type'),
    error: document.getElementById('form-error'),
    list: document.getElementById('task-list'),
    empty: document.getElementById('empty'),
    summary: document.getElementById('summary'),
    filters: document.getElementById('filters'),
    badge: document.getElementById('build-badge'),
    badgeText: document.getElementById('build-text'),
    footerMeta: document.getElementById('footer-meta'),
  };

  let tasks = [];
  let filter = 'all';

  const pad = (id) => `TF-${String(id).padStart(3, '0')}`;

  async function request(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function showError(message) {
    els.error.textContent = message || '';
    els.error.hidden = !message;
  }

  async function loadHealth() {
    try {
      const h = await request('/health');
      els.badge.dataset.state = 'ok';
      els.badgeText.textContent = `v${h.version} / build ${h.build}`;
      els.footerMeta.textContent = `status ${h.status} / uptime ${h.uptime}s`;
    } catch {
      els.badge.dataset.state = 'down';
      els.badgeText.textContent = 'Offline';
      els.footerMeta.textContent = 'status unreachable';
    }
  }

  async function loadTasks() {
    try {
      tasks = await request('/api/tasks');
      showError('');
    } catch (err) {
      showError(err.message);
    }
    render();
  }

  function buildRow(task) {
    const li = document.createElement('li');
    li.className = 'row';
    li.dataset.id = task.id;
    li.dataset.status = task.status;

    const id = document.createElement('span');
    id.className = 'row-id';
    id.textContent = pad(task.id);

    const main = document.createElement('div');
    main.className = 'row-main';
    const title = document.createElement('p');
    title.className = 'row-title';
    title.textContent = task.title;
    const type = document.createElement('span');
    type.className = 'row-type';
    type.dataset.type = task.type;
    type.textContent = task.type;
    main.append(title, type);

    const group = document.createElement('div');
    group.className = 'status';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', `Status for ${pad(task.id)}`);
    Object.entries(STATUS_LABELS).forEach(([value, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.action = 'status';
      btn.dataset.value = value;
      btn.setAttribute('aria-pressed', String(task.status === value));
      btn.textContent = label;
      group.append(btn);
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.dataset.action = 'remove';
    remove.textContent = 'Remove';

    li.append(id, main, group, remove);
    return li;
  }

  function render() {
    const visible = filter === 'all' ? tasks : tasks.filter((t) => t.status === filter);
    els.list.replaceChildren(...visible.map(buildRow));
    els.empty.hidden = visible.length > 0;
    els.empty.textContent = tasks.length
      ? 'No entries match this filter.'
      : 'Nothing logged yet. Add the first entry above.';

    const done = tasks.filter((t) => t.status === 'done').length;
    els.summary.textContent = `${tasks.length} ${tasks.length === 1 ? 'entry' : 'entries'} / ${done} done`;
  }

  els.form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = els.form.querySelector('button');
    submit.disabled = true;
    try {
      const task = await request('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({ title: els.title.value, type: els.type.value }),
      });
      tasks.push(task);
      els.title.value = '';
      showError('');
      render();
      els.title.focus();
    } catch (err) {
      showError(err.message);
    } finally {
      submit.disabled = false;
    }
  });

  els.list.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const id = Number(button.closest('.row').dataset.id);

    try {
      if (button.dataset.action === 'status') {
        const updated = await request(`/api/tasks/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: button.dataset.value }),
        });
        tasks = tasks.map((t) => (t.id === id ? updated : t));
      } else {
        await request(`/api/tasks/${id}`, { method: 'DELETE' });
        tasks = tasks.filter((t) => t.id !== id);
      }
      showError('');
      render();
    } catch (err) {
      showError(err.message);
    }
  });

  els.filters.addEventListener('click', (event) => {
    const button = event.target.closest('.filter');
    if (!button) return;
    filter = button.dataset.filter;
    els.filters.querySelectorAll('.filter').forEach((b) => {
      b.classList.toggle('is-active', b === button);
    });
    render();
  });

  loadHealth();
  loadTasks();
  setInterval(loadHealth, 30000);
})();
