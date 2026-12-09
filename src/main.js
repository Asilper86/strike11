import { UIController } from './ui/UIController.js';
import { applyGlobalVisualSettings } from './engine/UserProfileStore.js';
import { installBrowserPolyfills } from './engine/DeviceCompat.js';

installBrowserPolyfills();
applyGlobalVisualSettings();

document.addEventListener('DOMContentLoaded', () => {
  const app = new UIController();
  app.init();

  // Cerrar cualquier modal abierto con Escape en escritorio/teclado externo
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const celeb = document.getElementById('modal-celebration-stage');
      if (celeb && celeb.classList.contains('open')) {
        document.getElementById('btn-celeb-close')?.click();
        return;
      }
      const ceremony = document.getElementById('modal-trophy-ceremony');
      if (ceremony && ceremony.classList.contains('open')) {
        document.getElementById('btn-ceremony-next')?.click();
        return;
      }
      document.querySelectorAll('.modal-backdrop.open').forEach(m => {
        if (m.id !== 'modal-match-end' && m.id !== 'modal-trophy-ceremony' && m.id !== 'modal-celebration-stage') m.classList.remove('open');
      });
    }
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  window.addEventListener('online', () => {
    if (typeof app.handleBackOnline === 'function') {
      app.handleBackOnline();
    }
  });
});
