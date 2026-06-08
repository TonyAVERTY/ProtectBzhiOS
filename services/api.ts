import * as SecureStore from 'expo-secure-store';
import { API_BASE, API_ORIGIN } from '../config';

/**
 * Service API SecureBzh.
 *
 * Le backend PHP authentifie par session (cookie `sbz_session`). Sur mobile,
 * on récupère l'identifiant de session renvoyé par /auth-email.php au login
 * et on le renvoie manuellement dans l'en-tête `Cookie` à chaque requête.
 * Le token CSRF (requis par les endpoints de modification) est stocké de la
 * même manière.
 */

const SESSION_KEY = 'sbz.session';
const CSRF_KEY = 'sbz.csrf';

export type User = {
  id: number;
  email: string;
  name: string;
  plan: string;
};

export type Site = {
  id: number;
  name: string;
  url: string;
  status: 'online' | 'offline' | 'unknown';
  last_checked_at: string | null;
  uptime_pct: number | null;
  avg_response_ms: number | null;
  check_interval?: number;
  maintenance_mode?: boolean;
};

export type ActivityEvent = {
  status: 'online' | 'offline' | 'unknown';
  name: string | null;
  url: string;
  response_time_ms: number | null;
  checked_at: string;
  time_ago: string;
};

export type Overview = {
  total_sites: number;
  online: number;
  offline: number;
  health_score: number;
  checks_today: number;
  avg_response_ms: number;
  last_incident: { name: string | null; url: string; checked_at: string; time_ago: string } | null;
  recent_activity: ActivityEvent[];
};

export type TeamMember = {
  id: number;
  email: string;
  name: string | null;
  avatar: string | null;
  accepted: boolean;
  joined_ago: string | null;
  invite_link: string;
};

export type Team = {
  can_invite: boolean;
  members: TeamMember[];
};

export type PlanFeature = { key: string; label: string; description: string };

export type Account = {
  user: { id: number; email: string; name: string; avatar_url: string | null };
  plan: {
    id: string;
    name: string;
    price_label: string;
    site_limit: number;
    tagline: string;
    features: PlanFeature[];
  };
  site_count: number;
  subscription: {
    period_end_fr: string | null;
    card_brand: string | null;
    card_last4: string | null;
    pending_name: string | null;
    pending_date: string | null;
  } | null;
  manage_url: string;
};

/** Erreur métier portant le code HTTP et le message renvoyé par l'API. */
export class ApiError extends Error {
  status: number;
  payload: any;
  constructor(message: string, status: number, payload?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

// ── Stockage session / CSRF ────────────────────────────────────────────────

async function getSession(): Promise<string | null> {
  return SecureStore.getItemAsync(SESSION_KEY);
}

async function setSession(value: string | null): Promise<void> {
  if (value) await SecureStore.setItemAsync(SESSION_KEY, value);
  else await SecureStore.deleteItemAsync(SESSION_KEY);
}

async function getCsrf(): Promise<string | null> {
  return SecureStore.getItemAsync(CSRF_KEY);
}

async function setCsrf(value: string | null): Promise<void> {
  if (value) await SecureStore.setItemAsync(CSRF_KEY, value);
  else await SecureStore.deleteItemAsync(CSRF_KEY);
}

export async function hasSession(): Promise<boolean> {
  return (await getSession()) !== null;
}

// ── Requête générique ──────────────────────────────────────────────────────

type RequestOptions = {
  method?: 'GET' | 'POST';
  /** Corps form-urlencoded (clé/valeur). */
  form?: Record<string, string | number | undefined>;
  /** Inclut automatiquement le token CSRF dans le corps. */
  withCsrf?: boolean;
};

async function request<T = any>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = 'GET', form, withCsrf } = opts;
  const session = await getSession();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    Origin: API_ORIGIN,
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (session) {
    headers['Cookie'] = `sbz_session=${session}`;
  }

  let body: string | undefined;
  if (method === 'POST') {
    const params = new URLSearchParams();
    if (form) {
      for (const [k, v] of Object.entries(form)) {
        if (v !== undefined) params.append(k, String(v));
      }
    }
    if (withCsrf) {
      const csrf = await getCsrf();
      if (csrf) params.append('_csrf', csrf);
    }
    body = params.toString();
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }

  const res = await fetch(`${API_BASE}${path}`, { method, headers, body });

  // Capturer un éventuel cookie de session renvoyé (renouvellement côté serveur).
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) {
    const m = setCookie.match(/sbz_session=([^;]+)/);
    if (m && m[1] && m[1] !== 'deleted') {
      await setSession(m[1]);
    }
  }

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const message = data?.error || data?.message || `Erreur ${res.status}`;
    throw new ApiError(message, res.status, data);
  }

  return data as T;
}

// ── Authentification ───────────────────────────────────────────────────────

export type LoginResult = {
  success: boolean;
  user: User;
  csrf: string;
  session: string;
};

export async function login(email: string, password: string): Promise<LoginResult> {
  const data = await request<LoginResult & { error?: string }>('/auth-email.php', {
    method: 'POST',
    form: { action: 'login', email, password },
  });

  if (data?.session) await setSession(data.session);
  if (data?.csrf) await setCsrf(data.csrf);

  return data;
}

/** Inscription : renvoie pending_verification (email de confirmation envoyé). */
export async function register(
  email: string,
  password: string,
  passwordConfirm: string
): Promise<{ pending_verification?: boolean; error?: string }> {
  return request('/auth-email.php', {
    method: 'POST',
    form: {
      action: 'register',
      email,
      password,
      password_confirm: passwordConfirm,
    },
  });
}

/**
 * Finalise une connexion OAuth (Google/Apple) : enregistre la session et le
 * token CSRF renvoyés par le callback web, puis charge le profil utilisateur.
 */
export async function completeOAuth(session: string, csrf: string): Promise<User> {
  await setSession(session);
  await setCsrf(csrf);
  const { user } = await me();
  return user;
}

/** Vérifie la session courante et rafraîchit le token CSRF. */
export async function me(): Promise<{ user: User; csrf: string }> {
  const data = await request<{ user: User; csrf: string }>('/me.php');
  if (data?.csrf) await setCsrf(data.csrf);
  return data;
}

export async function logout(): Promise<void> {
  try {
    await request('/logout.php', { method: 'POST' });
  } catch {
    // On efface l'état local quoi qu'il arrive.
  } finally {
    await setSession(null);
    await setCsrf(null);
  }
}

// ── Sites ──────────────────────────────────────────────────────────────────

export async function getSites(): Promise<Site[]> {
  const data = await request<{ sites: Site[] }>('/get-sites-data.php');
  return data.sites || [];
}

export async function addSite(url: string, name: string): Promise<any> {
  return request('/add-site.php', {
    method: 'POST',
    form: { url, name },
    withCsrf: true,
  });
}

export async function deleteSite(siteId: number): Promise<any> {
  return request('/delete-site.php', {
    method: 'POST',
    form: { site_id: siteId },
    withCsrf: true,
  });
}

/** Met à jour un site (nom, URL, fréquence, mode maintenance). */
export async function updateSite(
  siteId: number,
  fields: { name: string; url: string; check_interval: number; maintenance_mode: boolean }
): Promise<any> {
  return request('/update-site.php', {
    method: 'POST',
    form: {
      action: 'update',
      site_id: siteId,
      name: fields.name,
      url: fields.url,
      check_interval: fields.check_interval,
      // Le serveur lit la simple présence du champ (isset) → on l'omet si désactivé.
      ...(fields.maintenance_mode ? { maintenance_mode: 1 } : {}),
    },
    withCsrf: true,
  });
}

// ── Vue d'ensemble ───────────────────────────────────────────────────────────

export async function getOverview(): Promise<Overview> {
  return request<Overview>('/get-overview.php');
}

// ── Équipe ───────────────────────────────────────────────────────────────────

export async function getTeam(): Promise<Team> {
  return request<Team>('/get-team.php');
}

export async function inviteMember(email: string): Promise<{ message: string; invite_link: string }> {
  return request('/invite-member.php', {
    method: 'POST',
    form: { email },
    withCsrf: true,
  });
}

export async function revokeMember(memberId: number): Promise<any> {
  return request('/revoke-member.php', {
    method: 'POST',
    form: { member_id: memberId },
    withCsrf: true,
  });
}

// ── Compte / abonnement ──────────────────────────────────────────────────────

export async function getAccount(): Promise<Account> {
  return request<Account>('/get-account.php');
}

// ── Notifications push ───────────────────────────────────────────────────────

export async function registerPushToken(
  pushToken: string,
  platform: 'ios' | 'android'
): Promise<any> {
  return request('/register-push-token.php', {
    method: 'POST',
    form: { push_token: pushToken, platform },
  });
}
