/* =========================================================
   首页交互：登录状态 CTA / 预览卡片视差 / 数字增长
   ========================================================= */
(function () {
  'use strict';

  const { $, $$, Auth, currentTheme } = window.FL;

  // 已登录用户把主按钮改成「进入我的清单」
  if (Auth.isLoggedIn()) {
    $$('[data-cta]').forEach((link) => {
      link.setAttribute('href', '/app');
    });
    $$('[data-cta-label]').forEach((label) => {
      label.textContent = '进入我的清单';
    });
    const login = $('.nav-actions .btn-ghost');
    if (login) login.hidden = true;
  }

  // 鼠标移动时，产品预览轻轻跟随，增加一点“活着”的感觉
  const visual = $('.hero-visual');
  const tilt = $('.preview-tilt');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (visual && tilt && finePointer && !reduce) {
    let frame = 0;
    visual.addEventListener('pointermove', (event) => {
      const rect = visual.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        tilt.style.transform = `rotateY(${(x * 8).toFixed(2)}deg) rotateX(${(-y * 6).toFixed(
          2
        )}deg) translateY(-2px)`;
      });
    });
    visual.addEventListener('pointerleave', () => {
      tilt.style.transform = '';
    });
  }

  // 完成度数字进入视口后从 0 增长到目标值
  const numberEl = $('[data-count]');
  if (numberEl && 'IntersectionObserver' in window && !reduce) {
    const target = Number(numberEl.dataset.count) || 0;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          observer.disconnect();
          const start = performance.now();
          const duration = 1100;
          const tick = (now) => {
            const progress = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            numberEl.textContent = String(Math.round(target * eased));
            if (progress < 1) window.requestAnimationFrame(tick);
          };
          window.requestAnimationFrame(tick);
        });
      },
      { threshold: 0.6 }
    );
    observer.observe(numberEl);
  }

  // 让浏览器工具栏颜色与当前主题一致（入口页面首次加载时）
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', currentTheme() === 'dark' ? '#000000' : '#f5f5f7');
})();
