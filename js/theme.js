(function () {
  const root = document.documentElement;
  root.classList.remove('no-js');
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) { /* storage blocked */ }
  if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
})();
