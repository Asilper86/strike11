/**
 * Capa de compatibilidad y detección de capacidades multi-dispositivo
 * - Polyfill de CanvasRenderingContext2D.prototype.roundRect (iOS < 16, Android WebView < 99, Firefox < 112)
 * - Detección inteligente de dispositivos modestos / táctiles / ahorro de movimiento
 * - Altura real de viewport (--app-vh) para navegadores sin soporte de dvh
 */

export function installBrowserPolyfills() {
  // 1. Polyfill spec-compliant de ctx.roundRect para iOS 14/15 y navegadores antiguos
  if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function roundRectPolyfill(x, y, w, h, radii = 0) {
      let rTL, rTR, rBR, rBL;
      if (typeof radii === 'number') {
        rTL = rTR = rBR = rBL = Math.max(0, radii);
      } else if (Array.isArray(radii)) {
        rTL = Math.max(0, radii[0] ?? 0);
        rTR = Math.max(0, radii[1] ?? rTL);
        rBR = Math.max(0, radii[2] ?? rTL);
        rBL = Math.max(0, radii[3] ?? rTR);
      } else {
        rTL = rTR = rBR = rBL = 0;
      }
      const maxR = Math.min(Math.abs(w) * 0.5, Math.abs(h) * 0.5);
      rTL = Math.min(rTL, maxR);
      rTR = Math.min(rTR, maxR);
      rBR = Math.min(rBR, maxR);
      rBL = Math.min(rBL, maxR);

      this.moveTo(x + rTL, y);
      this.lineTo(x + w - rTR, y);
      this.quadraticCurveTo(x + w, y, x + w, y + rTR);
      this.lineTo(x + w, y + h - rBR);
      this.quadraticCurveTo(x + w, y + h, x + w - rBR, y + h);
      this.lineTo(x + rBL, y + h);
      this.quadraticCurveTo(x, y + h, x, y + h - rBL);
      this.lineTo(x, y + rTL);
      this.quadraticCurveTo(x, y, x + rTL, y);
      this.closePath();
      return this;
    };
  }

  // 2. Variable CSS --app-vh sincronizada para iOS 14/15 y WebViews antiguos sin dvh
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const syncVh = () => {
      const vh = (window.visualViewport?.height || window.innerHeight) * 0.01;
      document.documentElement.style.setProperty('--app-vh', `${vh.toFixed(3)}px`);
    };
    syncVh();
    window.addEventListener('resize', syncVh, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(syncVh, 150), { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncVh, { passive: true });
    }
  }
}

export function detectDeviceProfile() {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return { isTouch: false, isLowEnd: false, reducedMotion: false, recommendedMaxDpr: 2 };
  }
  const isTouch = Boolean(
    ('ontouchstart' in window) ||
    (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) ||
    window.matchMedia?.('(pointer: coarse)').matches
  );
  const cores = Number(navigator.hardwareConcurrency || 8);
  const mem = Number(navigator.deviceMemory || 8);
  const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const isLowEnd = cores <= 4 || mem <= 3 || reducedMotion;
  const recommendedMaxDpr = isLowEnd ? 1.25 : (isTouch ? 1.65 : 2);
  return { isTouch, isLowEnd, reducedMotion, recommendedMaxDpr };
}
