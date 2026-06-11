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

export type MemberAlerts = {
  offline: boolean;
  online: boolean;
  ssl: boolean;
  domain: boolean;
};

export type TeamMember = {
  id: number;
  email: string;
  name: string | null;
  avatar: string | null;
  accepted: boolean;
  joined_ago: string | null;
  invite_link: string;
  alerts: MemberAlerts;
};

export type Team = {
  can_invite: boolean;
  members: TeamMember[];
};

export type ReportIncident = {
  checked_at: string;
  time_ago: string;
  http_code: number | null;
  error: string | null;
};

export type ReportSite = {
  id: number;
  name: string | null;
  url: string;
  status: 'online' | 'offline' | 'unknown';
  uptime_pct: number | null;
  rt_avg: number;
  rt_min: number;
  rt_max: number;
  incidents: ReportIncident[];
  incident_count: number;
  total_checks: number;
};

export type ReportPeriod = 7 | 30 | 90;

export type PlanFeature = { key: string; label: string; description: string };

export type Account = {
  user: { id: number; email: string; name: string; avatar_url: string | null; totp_enabled: boolean };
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
  status_url: string;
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

/**
 * Message clair et actionnable affiché à l'utilisateur quand le serveur ne
 * fournit pas de message d'erreur exploitable (`error`/`message`). Jamais de
 * code technique brut ("Erreur 401", "Network request failed"…) à l'écran.
 */
function friendlyMessageForStatus(status: number): string {
  switch (status) {
    case 0:
      return 'Connexion impossible. Vérifiez votre connexion internet et réessayez.';
    case 401:
      return 'Votre session a expiré. Veuillez vous reconnecter.';
    case 403:
      return "Cette action n'est pas disponible avec votre offre actuelle.";
    case 404:
      return 'Information introuvable. Réessayez plus tard.';
    case 408:
      return 'Le serveur met trop de temps à répondre. Réessayez.';
    case 409:
      return 'Cette action n\'est plus possible. Actualisez la page et réessayez.';
    case 422:
      return 'Certaines informations sont invalides. Vérifiez et réessayez.';
    case 429:
      return 'Trop de tentatives. Merci de patienter quelques instants avant de réessayer.';
    default:
      if (status >= 500) {
        return 'Le service est momentanément indisponible. Réessayez dans quelques instants.';
      }
      return 'Une erreur est survenue. Réessayez.';
  }
}

/**
 * Appelé quand une requête authentifiée échoue avec 401 (session invalide ou
 * expirée) : permet à AuthContext de déconnecter l'utilisateur et d'afficher
 * un message clair, plutôt que de laisser l'écran bloqué sur des erreurs.
 */
let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

/** Endpoints d'authentification : un 401 y est un résultat normal (identifiants
 *  invalides), pas une session expirée → ne déclenche pas la déconnexion globale. */
function isAuthEndpoint(path: string): boolean {
  return path.startsWith('/auth-') || path.startsWith('/2fa-');
}

// ── Stockage session / CSRF ────────────────────────────────────────────────

async function getSession(): Promise<string | null> {
  return SecureStore.getItemAsync(SESSION_KEY);
}

// Horodatage du dernier stockage de session (connexion). Permet de détecter
// un 401 immédiatement après une connexion : sur certains flux (Apple
// notamment), le serveur peut mettre quelques centaines de ms à rendre la
// session disponible côté lecture juste après sa création.
let lastSessionSetAt = 0;

async function setSession(value: string | null): Promise<void> {
  if (value) {
    await SecureStore.setItemAsync(SESSION_KEY, value);
    lastSessionSetAt = Date.now();
  } else {
    await SecureStore.deleteItemAsync(SESSION_KEY);
  }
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
  /** Usage interne : un seul re-essai après un 401 juste après connexion. */
  _retried401?: boolean;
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
    // En-tête dédié : fiable sur React Native iOS, où le `Cookie` posé
    // manuellement peut être ignoré au profit du cookie-store natif.
    headers['X-Session-Id'] = session;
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

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method, headers, body });
  } catch {
    // Pas de réseau, DNS, timeout… → message clair plutôt que l'exception brute.
    throw new ApiError(friendlyMessageForStatus(0), 0);
  }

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
    const serverMessage =
      (typeof data?.error === 'string' && data.error) ||
      (typeof data?.message === 'string' && data.message) ||
      '';

    let message = serverMessage;
    if (!message) {
      // Sur les endpoints d'auth, un 401 signifie « identifiants/code
      // incorrects », pas une session expirée : message dédié pour ne
      // jamais afficher "Erreur 401" lors d'une saisie 2FA invalide.
      if (res.status === 401 && isAuthEndpoint(path)) {
        message = path.startsWith('/2fa-')
          ? 'Code incorrect. Vérifiez le code et réessayez.'
          : 'Identifiants incorrects. Vérifiez et réessayez.';
      } else {
        message = friendlyMessageForStatus(res.status);
      }
    }

    // Session invalide/expirée sur un endpoint authentifié : on nettoie l'état
    // local et on prévient AuthContext pour ramener l'utilisateur à l'écran
    // de connexion avec un message clair.
    // On ne le fait que si la session utilisée pour CETTE requête est toujours
    // celle stockée : une requête lancée avant la connexion (ex. enregistrement
    // du token push au démarrage, sans session) peut renvoyer 401 bien APRÈS
    // qu'une connexion a réussi entre-temps — il ne faut alors pas déconnecter
    // l'utilisateur qui vient tout juste de se connecter.
    if (res.status === 401 && !isAuthEndpoint(path) && session) {
      const currentSession = await getSession();
      if (currentSession === session) {
        // Connexion établie il y a moins de 5 s : un 401 immédiat peut venir
        // d'une latence de propagation de session côté serveur (observé après
        // une connexion Apple) plutôt que d'une session réellement invalide.
        // Un seul re-essai après une brève pause évite de déconnecter à tort.
        if (!opts._retried401 && Date.now() - lastSessionSetAt < 5000) {
          await new Promise((r) => setTimeout(r, 600));
          return request<T>(path, { ...opts, _retried401: true });
        }
        await setSession(null);
        await setCsrf(null);
        unauthorizedHandler?.();
      }
    }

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

export async function login(
  email: string,
  password: string
): Promise<LoginResult & { requires_2fa?: boolean }> {
  const data = await request<LoginResult & { error?: string; requires_2fa?: boolean }>(
    '/auth-email.php',
    {
      method: 'POST',
      form: { action: 'login', email, password },
    }
  );

  // En 2FA, pas de session renvoyée ici : on attend le code (verify2FA).
  if (data?.session) await setSession(data.session);
  if (data?.csrf) await setCsrf(data.csrf);

  return data;
}

/** Étape 2 de la connexion : valide le code TOTP et finalise la session. */
export async function verify2FA(code: string): Promise<LoginResult> {
  const data = await request<LoginResult & { error?: string }>('/2fa-verify.php', {
    method: 'POST',
    form: { code },
  });
  if (data?.session) await setSession(data.session);
  if (data?.csrf) await setCsrf(data.csrf);
  return data;
}

// ── 2FA (gestion) ────────────────────────────────────────────────────────────

export async function setup2FA(): Promise<{ secret: string; otpauth_uri: string }> {
  return request('/2fa-setup.php', { method: 'POST', withCsrf: true });
}

export async function enable2FA(code: string): Promise<any> {
  return request('/2fa-enable.php', { method: 'POST', form: { code }, withCsrf: true });
}

export async function disable2FA(code: string): Promise<any> {
  return request('/2fa-disable.php', { method: 'POST', form: { code }, withCsrf: true });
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
 * Prépare l'étape 2FA après un OAuth (Google/Apple) : stocke la session « en
 * attente » renvoyée par le serveur, pour que /2fa-verify.php la retrouve.
 */
export async function beginOAuth2FA(session: string): Promise<void> {
  await setSession(session);
}

/**
 * Connexion native « Sign in with Apple » : envoie l'identity token obtenu via
 * la feuille iOS, enregistre la session/CSRF renvoyés. Aucun navigateur.
 * Peut renvoyer `requires_2fa` si la double authentification est active.
 */
export async function loginApple(
  identityToken: string,
  fullName?: string,
  email?: string
): Promise<LoginResult & { requires_2fa?: boolean }> {
  const data = await request<LoginResult & { error?: string; requires_2fa?: boolean }>('/auth-apple.php', {
    method: 'POST',
    form: {
      identity_token: identityToken,
      full_name: fullName,
      email,
    },
  });

  if (data?.session) await setSession(data.session);
  if (data?.csrf) await setCsrf(data.csrf);

  return data;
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

/** Export RGPD : récupère toutes les données personnelles de l'utilisateur. */
export async function exportData(): Promise<any> {
  return request('/export-data.php');
}

// ── Sécurité ─────────────────────────────────────────────────────────────────

export type AuditEntry = {
  action: string;
  label: string;
  ip: string | null;
  time_ago: string;
};

/** Déconnecte tous les autres appareils (l'appareil courant reste connecté). */
export async function revokeSessions(): Promise<any> {
  return request('/revoke-sessions.php', { method: 'POST', withCsrf: true });
}

/** Récupère le journal d'activité du compte. */
export async function getAuditLog(): Promise<AuditEntry[]> {
  const data = await request<{ entries: AuditEntry[] }>('/get-audit-log.php');
  return data.entries || [];
}

/** Supprime définitivement le compte (exigence App Store). */
export async function deleteAccount(): Promise<void> {
  try {
    await request('/delete-account.php', { method: 'POST', withCsrf: true });
  } finally {
    await setSession(null);
    await setCsrf(null);
  }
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

export type SiteCheck = {
  status: 'online' | 'offline' | 'unknown';
  response_time_ms: number | null;
  http_code: number | null;
  checked_at: string;
  time_ago: string;
};

/** Infos SSL — `null` si l'offre de l'utilisateur n'inclut pas la feature. */
export type SslInfo = {
  valid: boolean | null;
  issuer: string | null;
  expires_at: string | null;
  days_left: number | null;
  checked_at: string | null;
};

/** Infos domaine — `null` si l'offre de l'utilisateur n'inclut pas la feature. */
export type DomainInfo = {
  expires_at: string | null;
  days_left: number | null;
  checked_at: string | null;
};

export type SiteDetail = {
  id: number;
  name: string | null;
  url: string;
  status: 'online' | 'offline' | 'unknown';
  check_interval: number;
  last_checked_at: string | null;
  uptime_24h: number | null;
  uptime_7d: number | null;
  avg_response_ms: number;
  history: SiteCheck[];
  ssl: SslInfo | null;
  domain: DomainInfo | null;
};

export async function getSiteDetail(siteId: number): Promise<SiteDetail> {
  return request<SiteDetail>(`/get-site-detail.php?site_id=${siteId}`);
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

/** Met à jour les types d'alertes reçus par un membre (présence = activé). */
export async function updateMemberAlerts(
  memberId: number,
  alerts: { offline: boolean; online: boolean; ssl: boolean; domain: boolean }
): Promise<any> {
  return request('/update-member-alerts.php', {
    method: 'POST',
    form: {
      member_id: memberId,
      ...(alerts.offline ? { alert_offline: 1 } : {}),
      ...(alerts.online ? { alert_online: 1 } : {}),
      ...(alerts.ssl ? { alert_ssl: 1 } : {}),
      ...(alerts.domain ? { alert_domain: 1 } : {}),
    },
    withCsrf: true,
  });
}

// ── Réordonnancement des sites ───────────────────────────────────────────────

export async function reorderSites(orderedIds: number[]): Promise<any> {
  return request('/reorder-sites.php', {
    method: 'POST',
    form: { site_ids: JSON.stringify(orderedIds) },
    withCsrf: true,
  });
}

// ── Rapports (Business) ──────────────────────────────────────────────────────

export async function getReports(period: ReportPeriod = 30): Promise<ReportSite[]> {
  const data = await request<{ reports: ReportSite[] }>(`/get-reports.php?period=${period}`);
  return data.reports || [];
}

// ── Compte / abonnement ──────────────────────────────────────────────────────

export async function getAccount(): Promise<Account> {
  return request<Account>('/get-account.php');
}

// ── Signalement de problème (« secouer pour signaler ») ─────────────────────

/** Envoie un signalement au serveur, qui le transmet par email au support. */
export async function reportProblem(
  message: string,
  meta: { appVersion: string; platform: string; userEmail?: string }
): Promise<any> {
  return request('/report-problem.php', {
    method: 'POST',
    form: {
      message,
      app_version: meta.appVersion,
      platform: meta.platform,
      user_email: meta.userEmail,
    },
  });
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
