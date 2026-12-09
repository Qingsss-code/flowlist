/* =========================================================
   Flowlist 公共脚本：图标 / 主题 / 请求 / 提示 / 小工具
   ========================================================= */
(function () {
  'use strict';

  const TOKEN_KEY = 'flowlist.token';
  const USER_KEY = 'flowlist.user';
  const THEME_KEY = 'flowlist.theme';

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  /* ---------- 图标：内联 SVG，避免额外网络请求 ---------- */
  const ICONS = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    trash:
      '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
    pencil:
      '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    inbox:
      '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    sparkles:
      '<path d="m12 3 1.9 4.9L19 9.8l-5.1 1.9L12 16.6l-1.9-4.9L5 9.8l5.1-1.9Z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9Z"/>',
    logout:
      '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.58-6 8-6s8 2 8 6"/>',
    target:
      '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  };

  function icon(name, className) {
    const path = ICONS[name] || '';
    return `<svg class="icon${className ? ' ' + className : ''}" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  }

  /* ---------- 主题 ---------- */
  const themeMeta = () => document.querySelector('meta[name="theme-color"]');

  function applyTheme(next, persist) {
    document.documentElement.dataset.theme = next;
    const meta = themeMeta();
    if (meta) meta.setAttribute('content', next === 'dark' ? '#000000' : '#f5f5f7');
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (e) {
        /* 隐私模式下可能不可写，忽略 */
      }
    }
    syncThemeButtons(next);
  }

  function currentTheme() {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function syncThemeButtons(theme) {
    $$('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-label', theme === 'dark' ? '切换到浅色模式' : '切换到深色模式');
      btn.setAttribute('title', theme === 'dark' ? '切换到浅色模式' : '切换到深色模式');
    });
  }

  function toggleTheme(event) {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!document.startViewTransition || reduce) {
      applyTheme(next, true);
      return;
    }

    const point = event && typeof event.clientX === 'number'
      ? { x: event.clientX, y: event.clientY }
      : { x: window.innerWidth / 2, y: window.innerHeight / 2 };

    const transition = document.startViewTransition(() => applyTheme(next, true));
    transition.ready
      .then(() => {
        const radius = Math.hypot(
          Math.max(point.x, window.innerWidth - point.x),
          Math.max(point.y, window.innerHeight - point.y)
        );
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${point.x}px ${point.y}px)`,
              `circle(${radius}px at ${point.x}px ${point.y}px)`,
            ],
          },
          {
            duration: 520,
            easing: 'cubic-bezier(0.22, 0.8, 0.28, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => {});
  }

  function initTheme() {
    applyTheme(currentTheme(), false);
    $$('[data-theme-toggle]').forEach((btn) => {
      btn.addEventListener('click', toggleTheme);
    });

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event) => {
      let saved = null;
      try {
        saved = localStorage.getItem(THEME_KEY);
      } catch (e) {
        /* ignore */
      }
      if (!saved) applyTheme(event.matches ? 'dark' : 'light', false);
    };
    if (typeof media.addEventListener === 'function') media.addEventListener('change', onChange);
  }

  /* ---------- 登录状态 ---------- */
  const Auth = {
    getToken() {
      try {
        return localStorage.getItem(TOKEN_KEY);
      } catch (e) {
        return null;
      }
    },
    getUser() {
      try {
        const raw = localStorage.getItem(USER_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },
    setSession(token, user) {
      try {
        localStorage.setItem(TOKEN_KEY, token);
        localStorage.setItem(USER_KEY, JSON.stringify(user));
      } catch (e) {
        /* ignore */
      }
    },
    clear() {
      try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
      } catch (e) {
        /* ignore */
      }
    },
    isLoggedIn() {
      return Boolean(this.getToken());
    },
  };

  /* ---------- 请求封装 ---------- */
  async function api(path, options) {
    const opts = options || {};
    const headers = {};
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

    const token = Auth.getToken();
    if (opts.auth !== false && token) headers.Authorization = 'Bearer ' + token;

    let response;
    try {
      response = await fetch(path, {
        method: opts.method || 'GET',
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        cache: 'no-store',
      });
    } catch (err) {
      throw new Error('网络连接失败，请检查网络后重试');
    }

    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (e) {
      data = null;
    }

    if (!response.ok || (data && data.ok === false)) {
      const message =
        (data && data.error) ||
        (response.status === 401
          ? '登录状态已失效，请重新登录'
          : response.status === 404
          ? '接口不存在'
          : '请求失败，请稍后重试');
      const error = new Error(message);
      error.status = response.status;
      error.code = data && data.code;
      if (response.status === 401 && opts.auth !== false) Auth.clear();
      throw error;
    }

    return data || {};
  }

  /* ---------- 轻提示 ---------- */
  function toast(message, type) {
    let root = document.getElementById('toast-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'toast-root';
      root.className = 'toast-root';
      root.setAttribute('aria-live', 'polite');
      document.body.appendChild(root);
    }

    const el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' is-error' : '');
    el.setAttribute('role', 'status');
    el.innerHTML = icon(type === 'error' ? 'alert' : 'check') + '<span></span>';
    el.lastChild.textContent = message;
    root.appendChild(el);

    window.setTimeout(() => {
      el.classList.add('is-leaving');
      el.addEventListener('animationend', () => el.remove(), { once: true });
      window.setTimeout(() => el.remove(), 600);
    }, 2400);
  }

  /* ---------- 小工具 ---------- */
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (ch) => {
      switch (ch) {
        case '&':
          return '&amp;';
        case '<':
          return '&lt;';
        case '>':
          return '&gt;';
        case '"':
          return '&quot;';
        default:
          return '&#39;';
      }
    });
  }

  function relativeTime(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const diff = Date.now() - date.getTime();

    if (diff < 60 * 1000) return '刚刚';
    if (diff < 60 * 60 * 1000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / 3600000) + ' 小时前';
    if (diff < 7 * 24 * 60 * 60 * 1000) return Math.floor(diff / 86400000) + ' 天前';
    return date.getMonth() + 1 + ' 月 ' + date.getDate() + ' 日';
  }

  function greeting() {
    const hour = new Date().getHours();
    if (hour < 5) return '夜深了';
    if (hour < 9) return '早上好';
    if (hour < 12) return '上午好';
    if (hour < 14) return '中午好';
    if (hour < 18) return '下午好';
    return '晚上好';
  }

  function todayLabel() {
    const date = new Date();
    const week = '日一二三四五六'[date.getDay()];
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日 · 星期${week}`;
  }

  /** 只允许站内相对路径，防止 ?next= 被拿来做跳转钓鱼 */
  function safeNext(raw) {
    if (!raw) return '/app';
    if (raw.charAt(0) !== '/' || raw.charAt(1) === '/') return '/app';
    if (raw.startsWith('/api')) return '/app';
    return raw;
  }

  /* ---------- 页面级初始化 ---------- */
  function initNav() {
    const nav = document.querySelector('.nav');
    if (!nav) return;
    const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  function initReveal() {
    const items = $$('[data-reveal]');
    if (!items.length) return;
    if (!('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -48px' }
    );
    items.forEach((el, index) => {
      el.style.transitionDelay = (index % 3) * 70 + 'ms';
      observer.observe(el);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initNav();
    initReveal();
  });

  window.FL = {
    $,
    $$,
    icon,
    ICONS,
    Auth,
    api,
    toast,
    applyTheme,
    currentTheme,
    toggleTheme,
    escapeHtml,
    relativeTime,
    greeting,
    todayLabel,
    safeNext,
  };
})();
