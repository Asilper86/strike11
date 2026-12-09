/**
 * Servicio de Autenticación y Guardado en la Nube (Supabase Auth + PostgREST)
 * - Sin dependencias externas (fetch nativo 100% compatible con GitHub Pages y móvil)
 * - Email + Contraseña, refresco automático de JWT y sincronización multi-dispositivo
 */
const SUPABASE_URL = 'https://vaevjwmncwrzpqsjlpur.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Cc-wJFLJED6b5PoeaXWvbg_skqzK9t7';
const SESSION_KEY = 'strike11_cloud_session_v1';

function translateAuthError(rawMsg = '') {
  const m = String(rawMsg).toLowerCase();
  if (m.includes('invalid login credentials')) return 'Email o contraseña incorrectos.';
  if (m.includes('email not confirmed')) return 'Debes confirmar tu email antes de entrar. Revisa tu bandeja de entrada o spam.';
  if (m.includes('user already registered') || m.includes('already been registered')) return 'Este email ya tiene una cuenta. Prueba a iniciar sesión.';
  if (m.includes('password should be at least')) return 'La contraseña debe tener al menos 6 caracteres.';
  if (m.includes('unable to validate email') || m.includes('invalid format')) return 'Introduce un correo electrónico válido.';
  if (m.includes('rate limit') || m.includes('too many requests')) return 'Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.';
  if (m.includes('network') || m.includes('failed to fetch')) return 'Sin conexión a internet. Tus partidas siguen seguras en local.';
  return rawMsg || 'Error de conexión con el servidor.';
}

class CloudService {
  constructor() {
    this.session = null;
    this.syncState = 'idle'; // 'idle' | 'syncing' | 'synced' | 'error'
    this.lastSyncedAt = null;
    this.listeners = new Set();
    this.loadStoredSession();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.listeners.forEach(fn => {
      try { fn(this.getStatus()); } catch (_) {}
    });
  }

  getStatus() {
    return {
      loggedIn: Boolean(this.session?.access_token && this.session?.user),
      user: this.getUser(),
      syncState: this.syncState,
      lastSyncedAt: this.lastSyncedAt
    };
  }

  getUser() {
    const u = this.session?.user;
    if (!u) return null;
    const email = u.email || '';
    const metaName = u.user_metadata?.display_name || '';
    const displayName = metaName.trim() || (email ? email.split('@')[0] : 'Mánager');
    return { id: u.id, email, displayName };
  }

  isLoggedIn() {
    return Boolean(this.session?.access_token && this.session?.user);
  }

  loadStoredSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.access_token && parsed.user) {
        this.session = parsed;
      }
    } catch (_) {
      this.session = null;
    }
  }

  persistSession(sessionObj) {
    this.session = sessionObj;
    try {
      if (sessionObj) localStorage.setItem(SESSION_KEY, JSON.stringify(sessionObj));
      else localStorage.removeItem(SESSION_KEY);
    } catch (_) {}
    this.emit();
  }

  /**
   * Detecta retorno tras enlace de confirmación de email (#access_token=...)
   */
  async initFromUrlOrStorage() {
    try {
      if (typeof window !== 'undefined' && window.location.hash && window.location.hash.includes('access_token=')) {
        const params = new URLSearchParams(window.location.hash.slice(1));
        const access_token = params.get('access_token');
        const refresh_token = params.get('refresh_token');
        const hashType = params.get('type') || '';
        const expires_in = Number(params.get('expires_in') || 3600);
        if (access_token) {
          const user = await this.fetchUserWithToken(access_token);
          if (user) {
            this.persistSession({
              access_token,
              refresh_token,
              expires_at: Math.floor(Date.now() / 1000) + expires_in,
              user
            });
            try {
              window.history.replaceState(null, '', window.location.pathname + window.location.search);
            } catch (_) {}
            return { restoredFromHash: true, isRecovery: hashType === 'recovery' };
          }
        }
      }
    } catch (_) {}

    if (this.session) {
      const ok = await this.ensureValidToken();
      return { restoredFromStorage: ok };
    }
    return { restoredFromStorage: false };
  }

  async fetchUserWithToken(token) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${token}`
      }
    });
    if (!res.ok) return null;
    return res.json();
  }

  async ensureValidToken() {
    if (!this.session?.access_token) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    if (this.session.expires_at && this.session.expires_at - nowSec > 90) {
      return true;
    }
    if (!this.session.refresh_token) {
      this.persistSession(null);
      return false;
    }
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ refresh_token: this.session.refresh_token })
      });
      if (!res.ok) {
        if (res.status === 400 || res.status === 401) this.persistSession(null);
        return false;
      }
      const data = await res.json();
      if (data.access_token && data.user) {
        this.persistSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token || this.session.refresh_token,
          expires_at: data.expires_at || (nowSec + Number(data.expires_in || 3600)),
          user: data.user
        });
        return true;
      }
    } catch (_) {
      return Boolean(this.session?.access_token);
    }
    return false;
  }

  async signUp(email, password, displayName = '') {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const redirectUrl = typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://asilper86.github.io/strike11/';

    const res = await fetch(`${SUPABASE_URL}/auth/v1/signup?redirect_to=${encodeURIComponent(redirectUrl)}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: cleanEmail,
        password,
        data: { display_name: String(displayName || '').trim() }
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(translateAuthError(data.msg || data.error_description || data.error || data.message));
    }

    // Si Confirm Email está desactivado, Supabase devuelve sesión directa
    if (data.access_token && data.user) {
      const nowSec = Math.floor(Date.now() / 1000);
      this.persistSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: data.expires_at || (nowSec + Number(data.expires_in || 3600)),
        user: data.user
      });
      return { loggedIn: true, needsEmailConfirm: false };
    }

    // Si el usuario ya existía con email confirmado, Supabase a veces devuelve identities: []
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('Este email ya está registrado. Prueba a iniciar sesión.');
    }

    return { loggedIn: false, needsEmailConfirm: true };
  }

  async signIn(email, password) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: cleanEmail, password })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(translateAuthError(data.msg || data.error_description || data.error || data.message));
    }
    if (!data.access_token || !data.user) {
      throw new Error('No se pudo abrir la sesión. Inténtalo de nuevo.');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    this.persistSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at || (nowSec + Number(data.expires_in || 3600)),
      user: data.user
    });
    return { loggedIn: true };
  }

  async sendPasswordReset(email) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Introduce tu correo electrónico primero.');
    }
    const redirectUrl = typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://asilper86.github.io/strike11/';

    const res = await fetch(`${SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectUrl)}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: cleanEmail })
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(translateAuthError(data.msg || data.error_description || data.error || data.message));
    }
    return { sent: true };
  }

  async updatePassword(newPassword) {
    const ok = await this.ensureValidToken();
    if (!ok) throw new Error('Sesión no válida. Vuelve a abrir el enlace de tu email.');
    if (!newPassword || newPassword.length < 6) {
      throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
    }
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${this.session.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ password: newPassword })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(translateAuthError(data.msg || data.error_description || data.error || data.message));
    }
    return { updated: true };
  }

  async signOut() {
    const token = this.session?.access_token;
    this.syncState = 'idle';
    this.lastSyncedAt = null;
    this.persistSession(null);
    if (token) {
      try {
        await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
          method: 'POST',
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${token}`
          }
        });
      } catch (_) {}
    }
  }

  /* ==================== CLOUD SAVES (public.user_saves) ==================== */
  async fetchAllSaves() {
    const ok = await this.ensureValidToken();
    if (!ok) return null;

    this.syncState = 'syncing';
    this.emit();
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/user_saves?select=slot_key,payload,updated_at`, {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${this.session.access_token}`
        }
      });
      if (!res.ok) {
        this.syncState = 'error';
        this.emit();
        return null;
      }
      const rows = await res.json();
      const map = {};
      if (Array.isArray(rows)) {
        rows.forEach(r => {
          map[r.slot_key] = { payload: r.payload, updated_at: r.updated_at };
        });
      }
      this.syncState = 'synced';
      this.lastSyncedAt = new Date().toISOString();
      this.emit();
      return map;
    } catch (_) {
      this.syncState = 'error';
      this.emit();
      return null;
    }
  }

  async upsertSave(slotKey, payloadObj) {
    const ok = await this.ensureValidToken();
    if (!ok) return false;

    this.syncState = 'syncing';
    this.emit();
    try {
      const nowIso = new Date().toISOString();
      const res = await fetch(`${SUPABASE_URL}/rest/v1/user_saves?on_conflict=user_id,slot_key`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${this.session.access_token}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify({
          user_id: this.session.user.id,
          slot_key: slotKey,
          payload: payloadObj,
          updated_at: nowIso
        })
      });
      if (!res.ok) {
        this.syncState = 'error';
        this.emit();
        return false;
      }
      this.syncState = 'synced';
      this.lastSyncedAt = nowIso;
      this.emit();
      return true;
    } catch (_) {
      this.syncState = 'error';
      this.emit();
      return false;
    }
  }

  async deleteSave(slotKey) {
    const ok = await this.ensureValidToken();
    if (!ok) return false;

    this.syncState = 'syncing';
    this.emit();
    try {
      const uid = encodeURIComponent(this.session.user.id);
      const sk = encodeURIComponent(slotKey);
      const res = await fetch(`${SUPABASE_URL}/rest/v1/user_saves?user_id=eq.${uid}&slot_key=eq.${sk}`, {
        method: 'DELETE',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${this.session.access_token}`
        }
      });
      this.syncState = res.ok ? 'synced' : 'error';
      if (res.ok) this.lastSyncedAt = new Date().toISOString();
      this.emit();
      return res.ok;
    } catch (_) {
      this.syncState = 'error';
      this.emit();
      return false;
    }
  }

  /* ==================== GLOBAL SURVIVAL LEADERBOARD (OPTIONAL SUPABASE TABLE) ==================== */
  async fetchGlobalLeaderboard() {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/survival_leaderboard?select=display_name,team_id,streak,updated_at&order=streak.desc&limit=15`, {
        headers: { apikey: SUPABASE_KEY }
      });
      if (!res.ok) return [];
      const rows = await res.json();
      if (!Array.isArray(rows)) return [];
      return rows.map(r => ({
        name: r.display_name || 'Mánager',
        teamId: r.team_id || 'rma',
        streak: Number(r.streak || 0),
        cloud: true
      }));
    } catch (_) {
      return [];
    }
  }

  async submitLeaderboardScore(teamId, streak) {
    if (!streak || streak <= 0 || !this.isLoggedIn()) return false;
    const ok = await this.ensureValidToken();
    if (!ok) return false;
    const user = this.getUser();
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/survival_leaderboard?on_conflict=user_id`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${this.session.access_token}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify({
          user_id: user.id,
          display_name: user.displayName,
          team_id: teamId,
          streak,
          updated_at: new Date().toISOString()
        })
      });
      return res.ok;
    } catch (_) {
      return false;
    }
  }
}

export const cloudService = new CloudService();
