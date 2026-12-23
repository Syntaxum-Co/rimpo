// Runs at every page load: signs in to the pretend server, then opens a room.
(() => {
  const HS = 'http://127.0.0.1:8008';
  const set = (el, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const press = (...words) => {
    const b = [...document.querySelectorAll('button')].find((e) => words.includes(e.innerText.trim()));
    if (b) b.click();
    return !!b;
  };
  localStorage.setItem('i18nextLng', 'pt-BR');
  const began = Date.now();
  let asked = false;
  let opened = false;
  setInterval(() => {
    const { hash } = window.location;
    press('Agora não', 'Pular por enquanto', 'Skip for now');
    if (/home|direct/.test(hash) && document.body.innerText.includes('Financeiro')) {
      if (!opened) {
        opened = true;
        setTimeout(() => (window.location.hash = `/home/${encodeURIComponent('!produto:127.0.0.1')}/`), 1500);
        setTimeout(() => {
          if (/android/i.test(navigator.userAgent)) return;
          window.__TAURI_INTERNALS__.invoke('save_file', new TextEncoder().encode('oi'), {
            headers: { 'x-file-name': encodeURIComponent('Relatório.pdf') },
          });
        }, 30000);
      }
      return;
    }
    if (opened || Date.now() - began < 9000) return; // the sign-in screen has its picture first
    const user = document.querySelector('input[name=usernameInput]');
    if (user) {
      if (asked) return;
      asked = true;
      set(user, 'ana');
      set(document.querySelector('input[name=passwordInput]'), 'photo');
      setTimeout(() => press('Entrar', 'Sign in'), 400);
    } else if (!/login\/http/.test(hash)) window.location.hash = `/login/${encodeURIComponent(HS)}`;
    else press('Entrar', 'Sign in');
  }, 700);
})();
