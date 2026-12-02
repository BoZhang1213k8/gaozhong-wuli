(() => {
  const pending = [];
  let active = 0;

  function loadVisibleDurations() {
    while (active < 3 && pending.length) {
      const card = pending.shift();
      const label = card.querySelector('small');
      const frame = document.createElement('iframe');
      const url = new URL(card.href);
      url.searchParams.set('playback-duration', '');
      frame.hidden = true;
      frame.src = url.href;
      active++;
      label.textContent = '正在计算播放时长…';

      function finish(value) {
        if (!frame.isConnected) return;
        clearTimeout(timeout);
        frame.remove();
        label.textContent = value || '播放时长暂不可用';
        active--;
        loadVisibleDurations();
      }

      const timeout = setTimeout(() => finish(), 10000);
      frame.addEventListener('load', () => {
        finish(frame.contentDocument?.documentElement?.dataset.playbackDuration);
      }, { once: true });
      frame.addEventListener('error', () => finish(), { once: true });
      document.body.append(frame);
    }
  }

  const observer = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      pending.push(target);
    }
    loadVisibleDurations();
  });
  document.querySelectorAll('#units a.ch[id]').forEach(card => observer.observe(card));
})();
