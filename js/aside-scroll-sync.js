(() => {
  const desktop = window.matchMedia("(min-width: 769px)");
  let frame = 0;

  const update = () => {
    frame = 0;
    if (!desktop.matches) return;

    const sticky = document.querySelector("#aside-content .sticky_layout");
    const post = document.querySelector("#post");
    if (!sticky || !post) return;

    const maxAsideScroll = Math.max(0, sticky.scrollHeight - sticky.clientHeight);
    if (maxAsideScroll === 0) {
      sticky.scrollTop = 0;
      return;
    }

    const postRect = post.getBoundingClientRect();
    const postTop = window.scrollY + postRect.top;
    const available = Math.max(1, post.offsetHeight - window.innerHeight);
    const progress = Math.min(1, Math.max(0, (window.scrollY - postTop) / available));
    sticky.scrollTop = progress * maxAsideScroll;
  };

  const schedule = () => {
    if (frame) return;
    frame = window.requestAnimationFrame(update);
  };

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  desktop.addEventListener?.("change", schedule);
  window.addEventListener("load", schedule, { once: true });
  schedule();
})();
