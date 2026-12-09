/* =========================================================
   主界面逻辑：加载清单 / 增删改查 / 筛选 / 统计 / 账号菜单
   ========================================================= */
(function () {
  'use strict';

  const { $, $$, icon, Auth, api, toast, escapeHtml, relativeTime, greeting, todayLabel } = window.FL;

  if (!Auth.isLoggedIn()) {
    window.location.replace('/login?next=%2Fapp');
    return;
  }

  const els = {
    today: $('#today'),
    greeting: $('#greeting'),
    displayName: $('#display-name'),
    ring: $('#ring-value'),
    ringPercent: $('#ring-percent'),
    overviewTitle: $('#overview-title'),
    overviewCaption: $('#overview-caption'),
    statTotal: $('#stat-total'),
    statPending: $('#stat-pending'),
    statCompleted: $('#stat-completed'),
    countAll: $('#count-all'),
    countActive: $('#count-active'),
    countCompleted: $('#count-completed'),
    listCount: $('#list-count'),
    addForm: $('#add-form'),
    addInput: $('#add-input'),
    addBtn: $('#add-btn'),
    filters: $('#filters'),
    list: $('#todo-list'),
    skeleton: $('#skeleton'),
    empty: $('#empty'),
    emptyTitle: $('#empty-title'),
    emptyText: $('#empty-text'),
    suggestions: $('#empty-suggestions'),
    userArea: $('#user-area'),
    userChip: $('#user-chip'),
    userMenu: $('#user-menu'),
    avatar: $('#avatar'),
    userName: $('#user-name'),
    menuName: $('#menu-name'),
    menuUsername: $('#menu-username'),
    logout: $('#logout'),
  };

  const RING_LENGTH = 339.292;
  const state = {
    user: Auth.getUser(),
    todos: [],
    stats: { total: 0, completed: 0, pending: 0, percent: 0 },
    filter: 'all',
    loading: true,
    adding: false,
    editingId: null,
  };

  /* ---------------- 渲染 ---------------- */

  function paintUser(user) {
    if (!user) return;
    const name = user.displayName || user.username || '朋友';
    els.displayName.textContent = name;
    els.avatar.textContent = Array.from(name)[0] || 'F';
    els.userName.textContent = name;
    els.menuName.textContent = name;
    els.menuUsername.textContent = '@' + (user.username || '');
  }

  function recomputeStats() {
    const total = state.todos.length;
    const completed = state.todos.filter((t) => t.completed).length;
    return {
      total,
      completed,
      pending: total - completed,
      percent: total === 0 ? 0 : Math.round((completed / total) * 100),
    };
  }

  function renderStats() {
    const stats = state.stats;
    els.statTotal.textContent = stats.total;
    els.statPending.textContent = stats.pending;
    els.statCompleted.textContent = stats.completed;
    els.countAll.textContent = stats.total;
    els.countActive.textContent = stats.pending;
    els.countCompleted.textContent = stats.completed;
    els.listCount.textContent = `共 ${stats.total} 项`;
    els.ringPercent.textContent = stats.percent;

    // 下一帧再改 dashoffset，保证进度环有动画而不是直接跳到目标值
    window.requestAnimationFrame(() => {
      els.ring.style.strokeDashoffset = String(RING_LENGTH * (1 - stats.percent / 100));
    });

    if (state.loading) return;

    if (stats.total === 0) {
      els.overviewTitle.textContent = '清单还是空的';
      els.overviewCaption.textContent = '添加第一件事，开始今天。';
    } else if (stats.percent === 100) {
      els.overviewTitle.textContent = '全部完成，漂亮。';
      els.overviewCaption.textContent = `今天的 ${stats.total} 件都做完了，去休息一下吧。`;
    } else if (stats.completed === 0) {
      els.overviewTitle.textContent = '今天，从第一件开始';
      els.overviewCaption.textContent = `还有 ${stats.pending} 件待完成，慢慢来。`;
    } else {
      els.overviewTitle.textContent = `已完成 ${stats.completed} 件，还有 ${stats.pending} 件`;
      els.overviewCaption.textContent = `完成度 ${stats.percent}%，保持这个节奏。`;
    }
  }

  function metaText(todo) {
    if (todo.completed) {
      const at = todo.completedAt || todo.updatedAt;
      return at ? '已完成 · ' + relativeTime(at) : '已完成';
    }
    return todo.createdAt ? '创建于 ' + relativeTime(todo.createdAt) : '待完成';
  }

  function buildItem(todo, index, animate) {
    const li = document.createElement('li');
    li.className = 'todo-item' + (todo.completed ? ' is-done' : '') + (animate ? ' is-new' : '');
    li.dataset.id = String(todo.id);
    if (animate) li.style.animationDelay = Math.min(index * 35, 245) + 'ms';

    li.innerHTML = `
      <button class="check" type="button" data-action="toggle"></button>
      <div class="todo-main">
        <p class="todo-title"></p>
        <p class="todo-meta"></p>
      </div>
      <div class="todo-actions">
        <button class="icon-btn" type="button" data-action="edit" aria-label="重命名">
          ${icon('pencil')}
        </button>
        <button class="icon-btn is-danger" type="button" data-action="delete" aria-label="删除">
          ${icon('trash')}
        </button>
      </div>
    `;

    const check = li.querySelector('.check');
    check.innerHTML = icon('check');
    check.setAttribute('aria-pressed', String(todo.completed));
    check.setAttribute('aria-label', todo.completed ? '标记为未完成' : '标记为已完成');

    const title = li.querySelector('.todo-title');
    title.textContent = todo.title;

    li.querySelector('.todo-meta').textContent = metaText(todo);
    li.querySelector('[data-action="edit"]').setAttribute('aria-label', `重命名「${todo.title}」`);
    li.querySelector('[data-action="delete"]').setAttribute('aria-label', `删除「${todo.title}」`);

    return li;
  }

  function paintItem(li, todo) {
    if (!li) return;
    li.classList.toggle('is-done', todo.completed);
    const check = li.querySelector('.check');
    check.setAttribute('aria-pressed', String(todo.completed));
    check.setAttribute('aria-label', todo.completed ? '标记为未完成' : '标记为已完成');
    li.querySelector('.todo-meta').textContent = metaText(todo);
  }

  function filteredTodos() {
    if (state.filter === 'active') return state.todos.filter((t) => !t.completed);
    if (state.filter === 'completed') return state.todos.filter((t) => t.completed);
    return state.todos;
  }

  function renderEmpty() {
    const filter = state.filter;
    els.suggestions.hidden = false;

    if (filter === 'active') {
      els.emptyTitle.textContent = '没有进行中的事项';
      els.emptyText.textContent = '都完成了，去休息一下吧。';
      els.suggestions.hidden = true;
    } else if (filter === 'completed') {
      els.emptyTitle.textContent = '还没有已完成的事项';
      els.emptyText.textContent = '完成一件后，它会出现在这里。';
      els.suggestions.hidden = true;
    } else {
      els.emptyTitle.textContent = '清单还是空的';
      els.emptyText.textContent = '从上面添加第一件小事吧，哪怕只是「喝一杯水」。';
    }
  }

  function renderList(animate) {
    if (state.loading) return;

    const items = filteredTodos();
    const fragment = document.createDocumentFragment();
    items.forEach((todo, index) => fragment.appendChild(buildItem(todo, index, Boolean(animate))));

    els.list.innerHTML = '';
    els.list.appendChild(fragment);
    els.list.hidden = items.length === 0;
    els.empty.hidden = items.length > 0;
    if (items.length === 0) renderEmpty();
  }

  /* ---------------- 加载 ---------------- */

  async function load() {
    try {
      const [me, data] = await Promise.all([api('/api/auth/me'), api('/api/todos')]);
      state.user = me.user;
      Auth.setSession(Auth.getToken(), me.user);
      paintUser(me.user);

      state.todos = Array.isArray(data.todos) ? data.todos : [];
      state.stats = data.stats || recomputeStats();
      state.loading = false;

      els.skeleton.hidden = true;
      renderStats();
      renderList(true);
    } catch (err) {
      state.loading = false;
      if (err.status === 401) {
        window.location.replace('/login?next=%2Fapp');
        return;
      }
      showLoadError(err.message);
    }
  }

  function showLoadError(message) {
    els.skeleton.hidden = true;
    els.list.hidden = true;
    els.empty.hidden = false;
    els.emptyTitle.textContent = '加载失败';
    els.emptyText.textContent = message || '暂时无法加载清单，请稍后重试。';
    els.overviewTitle.textContent = '暂时无法加载';
    els.overviewCaption.textContent = '请检查网络或数据库配置后重试。';

    els.suggestions.innerHTML = '';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'suggestion';
    retry.textContent = '重新加载';
    retry.addEventListener('click', () => window.location.reload());
    els.suggestions.appendChild(retry);
    els.suggestions.hidden = false;
  }

  /* ---------------- 增删改 ---------------- */

  function updateAddState() {
    // 输入为空时不禁用按钮：点击后把焦点交给输入框，按钮保持鲜艳更好看
    els.addBtn.disabled = state.adding;
    els.addBtn.setAttribute('aria-busy', state.adding ? 'true' : 'false');
  }

  async function addTodo(title) {
    if (state.adding) return;
    state.adding = true;
    updateAddState();

    try {
      const data = await api('/api/todos', { method: 'POST', body: { title } });
      state.todos.unshift(data.todo);
      state.stats = data.stats;

      if (state.filter === 'completed') {
        setFilter('all');
      } else {
        renderList(false);
      }
      renderStats();

      const li = els.list.querySelector(`.todo-item[data-id="${data.todo.id}"]`);
      if (li) li.classList.add('is-new');

      els.addInput.value = '';
      toast('已添加');
      els.addInput.focus();
    } catch (err) {
      toast(err.message || '添加失败，请稍后重试', 'error');
    } finally {
      state.adding = false;
      updateAddState();
    }
  }

  async function toggleTodo(id, li) {
    const todo = state.todos.find((t) => t.id === id);
    if (!todo || li.dataset.busy) return;

    const previous = todo.completed;
    const next = !previous;
    li.dataset.busy = '1';

    // 先乐观更新界面，网络失败再回滚
    todo.completed = next;
    if (next) todo.completedAt = new Date().toISOString();
    else todo.completedAt = null;
    paintItem(li, todo);
    state.stats = recomputeStats();
    renderStats();

    try {
      const data = await api(`/api/todos/${id}`, { method: 'PATCH', body: { completed: next } });
      Object.assign(todo, data.todo);
      state.stats = data.stats;
      renderStats();

      if (state.filter !== 'all') {
        renderList(false);
      } else {
        paintItem(li, todo);
      }
      if (next) toast('完成一件，很棒。');
    } catch (err) {
      todo.completed = previous;
      todo.completedAt = null;
      state.stats = recomputeStats();
      renderStats();
      paintItem(li, todo);
      toast(err.message || '更新失败，请稍后重试', 'error');
    } finally {
      delete li.dataset.busy;
    }
  }

  async function deleteTodo(id, li) {
    if (li.dataset.busy) return;
    li.dataset.busy = '1';
    li.classList.add('is-removing');

    window.setTimeout(async () => {
      try {
        const data = await api(`/api/todos/${id}`, { method: 'DELETE' });
        state.todos = state.todos.filter((t) => t.id !== id);
        state.stats = data.stats;
        renderStats();
        renderList(false);
        toast('已删除');
      } catch (err) {
        li.classList.remove('is-removing');
        delete li.dataset.busy;
        toast(err.message || '删除失败，请稍后重试', 'error');
      }
    }, 230);
  }

  function startEdit(id, li) {
    if (state.editingId !== null) return;
    const todo = state.todos.find((t) => t.id === id);
    const titleEl = li.querySelector('.todo-title');
    if (!todo || !titleEl) return;

    state.editingId = id;
    const input = document.createElement('input');
    input.className = 'todo-edit-input';
    input.type = 'text';
    input.maxLength = 120;
    input.value = todo.title;
    input.setAttribute('aria-label', '修改待办内容');

    titleEl.replaceWith(input);
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);

    let settled = false;

    function restore() {
      const p = document.createElement('p');
      p.className = 'todo-title';
      p.textContent = todo.title;
      if (input.parentNode) input.replaceWith(p);
      state.editingId = null;
    }

    async function finish(save) {
      if (settled) return;
      settled = true;
      const value = input.value.trim();

      if (!save || !value || value === todo.title) {
        restore();
        return;
      }

      input.disabled = true;
      try {
        const data = await api(`/api/todos/${id}`, { method: 'PATCH', body: { title: value } });
        Object.assign(todo, data.todo);
        state.stats = data.stats;
        restore();
        renderStats();
        renderList(false);
        toast('已重命名');
      } catch (err) {
        settled = false;
        input.disabled = false;
        input.focus();
        toast(err.message || '重命名失败，请稍后重试', 'error');
      }
    }

    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        finish(true);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));
  }

  /* ---------------- 筛选 / 菜单 ---------------- */

  function setFilter(filter) {
    state.filter = filter;
    const buttons = $$('button[data-filter]', els.filters);
    const index = Math.max(
      0,
      buttons.findIndex((button) => button.dataset.filter === filter)
    );
    els.filters.style.setProperty('--i', String(index));
    buttons.forEach((button) => {
      const active = button.dataset.filter === filter;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
    });
    renderList(false);
  }

  function setMenu(open) {
    els.userMenu.hidden = !open;
    els.userChip.setAttribute('aria-expanded', String(open));
  }

  function bind() {
    els.today.textContent = todayLabel();
    els.greeting.textContent = greeting();

    els.addForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const title = els.addInput.value.trim();
      if (!title) {
        els.addInput.focus();
        return;
      }
      if (state.adding) return;
      addTodo(title);
    });

    els.addInput.addEventListener('input', updateAddState);

    els.list.addEventListener('click', (event) => {
      const actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;
      const li = actionEl.closest('.todo-item');
      if (!li) return;
      const id = Number(li.dataset.id);
      const action = actionEl.dataset.action;

      if (action === 'toggle') toggleTodo(id, li);
      else if (action === 'delete') deleteTodo(id, li);
      else if (action === 'edit') startEdit(id, li);
    });

    $$('button[data-filter]', els.filters).forEach((button) => {
      button.addEventListener('click', () => setFilter(button.dataset.filter));
    });

    els.suggestions.addEventListener('click', (event) => {
      const button = event.target.closest('[data-suggest]');
      if (!button) return;
      els.addInput.value = button.dataset.suggest;
      updateAddState();
      els.addInput.focus();
    });

    els.userChip.addEventListener('click', (event) => {
      event.stopPropagation();
      setMenu(els.userMenu.hidden);
    });

    document.addEventListener('click', (event) => {
      if (!els.userArea.contains(event.target)) setMenu(false);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') setMenu(false);
    });

    els.logout.addEventListener('click', () => {
      Auth.clear();
      window.location.replace('/login');
    });
  }

  function boot() {
    const cached = Auth.getUser();
    if (cached) paintUser(cached);
    updateAddState();
    bind();

    try {
      const flash = sessionStorage.getItem('flowlist.flash');
      if (flash) {
        sessionStorage.removeItem('flowlist.flash');
        window.setTimeout(() => toast(flash), 450);
      }
    } catch (e) {
      /* ignore */
    }

    load();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
