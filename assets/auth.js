/* =========================================================
   登录 / 注册逻辑
   ========================================================= */
(function () {
  'use strict';

  const { $, $$, Auth, api, safeNext } = window.FL;
  const form = $('#login-form') || $('#register-form');
  if (!form) return;

  const isRegister = form.id === 'register-form';
  const params = new URLSearchParams(window.location.search);
  const next = safeNext(params.get('next'));

  const errorBox = $(isRegister ? '#register-error' : '#login-error');
  const submit = $(isRegister ? '#register-submit' : '#login-submit');
  const usernameInput = form.querySelector('[name="username"]');
  const passwordInput = form.querySelector('[name="password"]');

  /* 已登录的用户访问登录/注册页时，直接进入清单 */
  if (Auth.isLoggedIn()) {
    api('/api/auth/me')
      .then(() => window.location.replace(next))
      .catch((err) => {
        if (err.status === 401) Auth.clear();
      });
  }

  /* 登录 / 注册互相跳转时保留 next */
  const toRegister = $('#to-register');
  const toLogin = $('#to-login');
  if (params.get('next')) {
    if (toRegister) toRegister.href = '/register?next=' + encodeURIComponent(next);
    if (toLogin) toLogin.href = '/login?next=' + encodeURIComponent(next);
  }

  /* 密码显示 / 隐藏 */
  $$('[data-eye]').forEach((button) => {
    button.addEventListener('click', () => {
      const input = button.parentElement.querySelector('input');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.classList.toggle('is-on', show);
      button.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
    });
  });

  function clearError() {
    errorBox.hidden = true;
    errorBox.querySelector('span').textContent = '';
    $$('.is-invalid', form).forEach((el) => el.classList.remove('is-invalid'));
  }

  function showError(message, field) {
    errorBox.querySelector('span').textContent = message;
    errorBox.hidden = false;
    if (field) {
      field.classList.add('is-invalid');
      field.focus();
    }
  }

  form.addEventListener('input', clearError);

  /* 登录页的演示账号：一键填入 */
  const demoFill = $('[data-demo-fill]');
  if (demoFill && !isRegister) {
    demoFill.addEventListener('click', () => {
      $('#login-username').value = 'demo';
      $('#login-password').value = 'demo1234';
      clearError();
      submit.focus();
    });
  }

  function setLoading(loading) {
    submit.classList.toggle('is-loading', loading);
    submit.disabled = loading;
    submit.setAttribute('aria-busy', loading ? 'true' : 'false');
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearError();

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username) return showError('请输入用户名', usernameInput);
    if (username.length < 3 || username.length > 20) {
      return showError('用户名需要 3–20 个字符', usernameInput);
    }
    if (isRegister && !/^[a-z0-9_\u4e00-\u9fa5]+$/i.test(username)) {
      return showError('用户名只能包含中文、字母、数字和下划线', usernameInput);
    }
    if (!password) return showError('请输入密码', passwordInput);
    if (password.length < 6) return showError('密码至少需要 6 位', passwordInput);

    if (isRegister) {
      const confirmInput = form.querySelector('[name="confirm"]');
      if (confirmInput.value !== password) {
        return showError('两次输入的密码不一致', confirmInput);
      }
    }

    setLoading(true);
    try {
      const payload = { username, password };
      if (isRegister) {
        payload.displayName = (form.querySelector('[name="displayName"]').value || '').trim();
      }

      const data = await api(isRegister ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST',
        body: payload,
        auth: false,
      });

      Auth.setSession(data.token, data.user);
      if (isRegister) {
        try {
          sessionStorage.setItem('flowlist.flash', '账号创建成功，欢迎加入 Flowlist');
        } catch (e) {
          /* ignore */
        }
      }
      window.location.replace(next);
    } catch (err) {
      setLoading(false);
      if (err.code === 'INVALID_CREDENTIALS') {
        showError(err.message, passwordInput);
        if (passwordInput.select) passwordInput.select();
      } else if (err.code === 'USERNAME_TAKEN') {
        showError(err.message, usernameInput);
      } else {
        showError(err.message || '操作失败，请稍后重试');
      }
    }
  });
})();
