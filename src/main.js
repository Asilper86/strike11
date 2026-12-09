import { UIController } from './ui/UIController.js';
import { applyGlobalVisualSettings } from './engine/UserProfileStore.js';

applyGlobalVisualSettings();

document.addEventListener('DOMContentLoaded', () => {
  const app = new UIController();
  app.init();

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
