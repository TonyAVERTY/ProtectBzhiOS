import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Alert,
  Linking,
  Switch,
  Share,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Clipboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { useAppLock, getBiometricSupport } from '../context/AppLockContext';
import AnimatedCubeScreen from '../components/AnimatedCubeScreen';
import * as api from '../services/api';
import type { Account, AuditEntry } from '../services/api';
import { sendLocalTestNotification } from '../services/notifications';
import { ThemeColors, PRIVACY_URL, TERMS_URL } from '../config';
import Shimmer from '../components/Shimmer';
import ErrorState from '../components/ErrorState';
import { useAutoRefresh } from '../hooks/useAutoRefresh';

export default function AccountScreen() {
  const { user, signOut } = useAuth();
  const { mode, setMode, colors } = useTheme();
  const { showToast } = useToast();
  const { enabled: lockEnabled, setEnabled: setLockEnabled } = useAppLock();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [account, setAccount] = useState<Account | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [twoFAMode, setTwoFAMode] = useState<null | 'enable' | 'disable'>(null);
  const [twoFASecret, setTwoFASecret] = useState('');
  const [twoFAUri, setTwoFAUri] = useState('');
  const [twoFACode, setTwoFACode] = useState('');
  const [twoFABusy, setTwoFABusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      setAccount(await api.getAccount());
      setError(false);
      api.getAuditLog().then(setAudit).catch(() => {});
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const handleRevokeSessions = () => {
    Alert.alert(
      'Autres appareils déconnectés',
      'Vous resterez connecté sur cet appareil. Tous les autres seront déconnectés. Continuer ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Déconnecter',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.revokeSessions();
              showToast('Autres appareils déconnectés', 'success');
            } catch (e: any) {
              showToast(e?.message || 'Action impossible.', 'error');
            }
          },
        },
      ]
    );
  };

  useAutoRefresh(load);

  const handleLogout = () => {
    Alert.alert('Déconnexion', 'Voulez-vous vous déconnecter ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Déconnexion', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  const openManage = () => {
    if (account?.manage_url) Linking.openURL(account.manage_url).catch(() => {});
  };

  const handleToggleLock = async (next: boolean) => {
    const ok = await setLockEnabled(next);
    if (!ok && next) {
      const sup = await getBiometricSupport();
      Alert.alert(
        'Verrouillage indisponible',
        sup.hasHardware && !sup.isEnrolled
          ? "Configurez d'abord Face ID / Touch ID ou un code de déverrouillage dans les Réglages iOS, puis réessayez."
          : "L'authentification a été annulée ou n'est pas disponible sur cet appareil."
      );
    }
  };

  const openUrl = (url: string) => Linking.openURL(url).catch(() => {});

  const copySecretKey = async () => {
    await Clipboard.setString(twoFASecret);
    showToast('Clé copiée dans le presse-papiers', 'success');
  };

  const openAuthApp = async () => {
    try {
      // Essayer d'ouvrir via l'URI otpauth
      await Linking.openURL(twoFAUri);
    } catch {
      // Fallback : copier la clé et conseiller l'utilisateur
      showToast(
        'Ouvrez Google Authenticator ou Microsoft Authenticator manuellement, puis ajoutez cette clé.',
        'info'
      );
      copySecretKey();
    }
  };

  const startEnable2FA = async () => {
    try {
      const { secret, otpauth_uri } = await api.setup2FA();
      setTwoFASecret(secret);
      setTwoFAUri(otpauth_uri);
      setTwoFACode('');
      setTwoFAMode('enable');
    } catch (e: any) {
      showToast(e?.message || 'Impossible de démarrer la configuration.', 'error');
    }
  };

  const confirm2FA = async () => {
    if (twoFACode.trim().length < 6) {
      showToast('Entrez le code à 6 chiffres.', 'info');
      return;
    }
    setTwoFABusy(true);
    try {
      if (twoFAMode === 'enable') {
        await api.enable2FA(twoFACode.trim());
        showToast('Double authentification activée', 'success');
      } else {
        await api.disable2FA(twoFACode.trim());
        showToast('Double authentification désactivée', 'success');
      }
      setTwoFAMode(null);
      setTwoFACode('');
      await load();
    } catch (e: any) {
      showToast(e?.message || 'Code incorrect.', 'error');
    } finally {
      setTwoFABusy(false);
    }
  };

  const handleShareStatus = () => {
    if (!account?.status_url) return;
    Share.share({
      title: 'Statut de mes services',
      message: `Suivez l'état de mes services en temps réel : ${account.status_url}`,
    }).catch(() => {});
  };

  const handleExportData = async () => {
    try {
      showToast('Préparation de votre export…', 'info');
      const data = await api.exportData();
      await Share.share({
        title: 'Mes données SecureBzh',
        message: JSON.stringify(data, null, 2),
      });
    } catch (e: any) {
      showToast(e?.message || 'Export impossible.', 'error');
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Supprimer mon compte',
      'Cette action est définitive. Tous vos sites, alertes et données seront supprimés, et votre abonnement éventuel sera annulé. Continuer ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            // Double confirmation pour une action irréversible.
            Alert.alert(
              'Confirmer la suppression',
              'Voulez-vous vraiment supprimer définitivement votre compte SecureBzh ?',
              [
                { text: 'Annuler', style: 'cancel' },
                {
                  text: 'Oui, supprimer',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      await api.deleteAccount();
                    } catch {
                      // Quoi qu'il arrive, on déconnecte localement.
                    } finally {
                      await signOut();
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  const themeOptions: { value: ThemeMode; label: string }[] = [
    { value: 'system', label: 'Système' },
    { value: 'light', label: 'Clair' },
    { value: 'dark', label: 'Sombre' },
  ];

  const name = account?.user.name || user?.name || '';
  const email = account?.user.email || user?.email || '';
  const initial = (name || email || '?')[0]?.toUpperCase();
  const planIsPaid = account ? account.plan.id !== 'free' : false;
  const planAccent = account?.plan.id === 'enterprise' ? '#FBBF24' : '#60A5FA';

  return (
    <AnimatedCubeScreen style={{ flex: 1 }}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.title}>Compte</Text>
        </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : error && !account ? (
        <ErrorState onRetry={load} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
        >
          {/* Profil */}
          <View style={styles.profileRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{name || 'Compte'}</Text>
              <Text style={styles.email}>{email}</Text>
            </View>
          </View>

          {/* Plan */}
          {account && (
            <View
              style={[
                styles.planCard,
                planIsPaid && {
                  borderWidth: 1.5,
                  borderColor: planAccent + '88',
                  overflow: 'hidden',
                },
              ]}
            >
              {planIsPaid && <Shimmer tint={planAccent + '55'} />}
              <View style={styles.planHeader}>
                <View>
                  <Text style={styles.planLabel}>Offre active</Text>
                  <Text style={[styles.planName, planIsPaid && { color: planAccent }]}>
                    {account.plan.name}
                    {planIsPaid ? ' ✨' : ''}
                  </Text>
                </View>
                <Text style={[styles.planPrice, planIsPaid && { color: planAccent }]}>
                  {account.plan.price_label}
                </Text>
              </View>

              <Text style={styles.planUsage}>
                {account.site_count} / {account.plan.site_limit} site
                {account.plan.site_limit > 1 ? 's' : ''} surveillé
                {account.site_count > 1 ? 's' : ''}
              </Text>

              {account.subscription?.period_end_fr && (
                <View style={styles.subRow}>
                  <Text style={styles.subLabel}>{'Prochain paiement'}</Text>
                  <Text style={styles.subVal}>{account.subscription.period_end_fr}</Text>
                </View>
              )}
              {account.subscription?.card_last4 && (
                <View style={styles.subRow}>
                  <Text style={styles.subLabel}>{'Paiement'}</Text>
                  <Text style={styles.subVal}>
                    {account.subscription.card_brand} ···{account.subscription.card_last4}
                  </Text>
                </View>
              )}
              {account.subscription?.pending_name && (
                <View style={styles.subRow}>
                  <Text style={styles.subLabel}>
                    Prévu le {account.subscription.pending_date || '—'}
                  </Text>
                  <Text style={styles.subVal}>→ {account.subscription.pending_name}</Text>
                </View>
              )}

              {/* Gestion d'abonnement existant uniquement (conformité App Store 3.1.1).
                  Aucun lien d'achat n'est proposé aux comptes gratuits depuis l'app. */}
              {account.plan.id !== 'free' && (
                <TouchableOpacity style={styles.manageBtn} onPress={openManage}>
                  <Text style={styles.manageBtnText}>Gérer mon abonnement sur le web ↗</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Fonctionnalités incluses */}
          {account && account.plan.features.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Inclus dans votre offre</Text>
              {account.plan.features.map((f) => (
                <View key={f.key} style={styles.featureRow}>
                  <Text style={styles.featureCheck}>✓</Text>
                  <Text style={styles.featureLabel}>{f.label}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Apparence */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Apparence</Text>
            <View style={styles.segment}>
              {themeOptions.map((opt) => {
                const active = mode === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[styles.segmentItem, active && styles.segmentItemActive]}
                    onPress={() => setMode(opt.value)}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Langue */}

          {/* Sécurité */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Sécurité</Text>
            <View style={styles.lockRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.lockTitle}>Verrouillage par Face ID / code</Text>
                <Text style={styles.lockDesc}>
                  Demande une authentification à chaque ouverture de l'app, pour protéger les
                  données de vos clients.
                </Text>
              </View>
              <Switch
                value={lockEnabled}
                onValueChange={handleToggleLock}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={styles.lockRow}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.lockTitle}>Double authentification (2FA)</Text>
                <Text style={styles.lockDesc}>
                  {account?.user.totp_enabled
                    ? 'Activée — un code est demandé à la connexion.'
                    : 'Ajoutez un code temporaire à la connexion (Google Authenticator, Authy…).'}
                </Text>
              </View>
              {account?.user.totp_enabled ? (
                <TouchableOpacity
                  style={styles.twoFABtnOff}
                  onPress={() => {
                    setTwoFACode('');
                    setTwoFAMode('disable');
                  }}
                >
                  <Text style={styles.twoFABtnOffText}>Désactiver</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={styles.twoFABtnOn} onPress={startEnable2FA}>
                  <Text style={styles.twoFABtnOnText}>Activer</Text>
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity style={styles.revokeSessionsBtn} onPress={handleRevokeSessions}>
              <Text style={styles.revokeSessionsText}>Déconnecter les autres appareils</Text>
            </TouchableOpacity>
          </View>

          {/* Activité du compte */}
          {audit.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Activité du compte</Text>
              {audit.slice(0, 8).map((a, i) => (
                <View key={i} style={styles.auditRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.auditLabel}>{a.label}</Text>
                    {a.ip ? <Text style={styles.auditIp}>{a.ip}</Text> : null}
                  </View>
                  <Text style={styles.auditTime}>{a.time_ago}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Légal */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Légal</Text>
            <TouchableOpacity style={styles.linkRow} onPress={() => openUrl(PRIVACY_URL)}>
              <Text style={styles.linkRowText}>Politique de confidentialité</Text>
              <Text style={styles.linkRowChevron}>↗</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.linkRow} onPress={() => openUrl(TERMS_URL)}>
              <Text style={styles.linkRowText}>Conditions générales</Text>
              <Text style={styles.linkRowChevron}>↗</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.linkRow} onPress={handleExportData}>
              <Text style={styles.linkRowText}>Exporter mes données (RGPD)</Text>
              <Text style={styles.linkRowChevron}>⬇</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.linkRow} onPress={handleShareStatus}>
              <Text style={styles.linkRowText}>Partager ma page de statut</Text>
              <Text style={styles.linkRowChevron}>↗</Text>
            </TouchableOpacity>
          </View>

          {/* Actions */}
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => sendLocalTestNotification()}>
            <Text style={styles.secondaryBtnText}>Tester une notification</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <Text style={styles.logoutBtnText}>Se déconnecter</Text>
          </TouchableOpacity>

          {/* Zone de danger */}
          <View style={styles.dangerZone}>
            <Text style={styles.dangerTitle}>Zone de danger</Text>
            <Text style={styles.dangerDesc}>
              La suppression de votre compte est définitive et irréversible.
            </Text>
            <TouchableOpacity style={styles.deleteBtn} onPress={handleDeleteAccount}>
              <Text style={styles.deleteBtnText}>Supprimer mon compte</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* Modale 2FA (activation / désactivation) */}
      <Modal
        visible={twoFAMode !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setTwoFAMode(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {twoFAMode === 'enable' ? 'Activer la 2FA' : 'Désactiver la 2FA'}
            </Text>

            {twoFAMode === 'enable' && (
              <>
                <Text style={styles.modalDesc}>
                  1. Ajoutez ce compte dans votre app d'authentification :
                </Text>
                <View style={styles.secretBox}>
                  <Text selectable style={styles.secretText}>
                    {twoFASecret}
                  </Text>
                  <TouchableOpacity
                    style={styles.copyBtn}
                    onPress={copySecretKey}
                  >
                    <Text style={styles.copyBtnText}>Copier</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  style={styles.openAuthBtn}
                  onPress={openAuthApp}
                >
                  <Text style={styles.openAuthText}>{"📱 Ouvrir mon app d'authentification"}</Text>
                </TouchableOpacity>
                <Text style={[styles.modalDesc, { marginTop: 8, fontSize: 12 }]}>
                  Si cela ne fonctionne pas, copiez la clé et ajoutez-la manuellement dans Google Authenticator, Microsoft Authenticator ou Authy.
                </Text>
                <Text style={styles.modalDesc}>2. Entrez le code à 6 chiffres généré :</Text>
              </>
            )}

            {twoFAMode === 'disable' && (
              <Text style={styles.modalDesc}>
                Entrez un code de votre app d'authentification pour confirmer.
              </Text>
            )}

            <TextInput
              style={styles.codeInput}
              placeholder="000000"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={6}
              value={twoFACode}
              onChangeText={setTwoFACode}
              editable={!twoFABusy}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalCancel]}
                onPress={() => setTwoFAMode(null)}
                disabled={twoFABusy}
              >
                <Text style={styles.modalCancelText}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalConfirm, twoFABusy && { opacity: 0.6 }]}
                onPress={confirm2FA}
                disabled={twoFABusy}
              >
                {twoFABusy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalConfirmText}>
                    {twoFAMode === 'enable' ? 'Activer' : 'Désactiver'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      </SafeAreaView>
    </AnimatedCubeScreen>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.card,
  },
  title: { fontSize: 24, fontWeight: '800', color: colors.text },
  scroll: { padding: 16, paddingBottom: 32 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 24 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: '#FFFFFF', fontWeight: '800', fontSize: 24 },
  name: { fontSize: 18, fontWeight: '700', color: colors.text },
  email: { fontSize: 14, color: colors.textFaint, marginTop: 2 },
  planCard: { backgroundColor: colors.card, borderRadius: 14, padding: 18, marginBottom: 24 },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  planLabel: {
    fontSize: 11,
    color: colors.textFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  planName: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 2 },
  planPrice: { fontSize: 15, fontWeight: '700', color: colors.primary },
  planUsage: { fontSize: 14, color: colors.textSoft, marginBottom: 12 },
  subRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  subLabel: { fontSize: 13, color: colors.textFaint },
  subVal: { fontSize: 13, color: colors.textSoft, fontWeight: '600' },
  manageBtn: {
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: colors.primary,
  },
  manageBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 12 },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentItemActive: { backgroundColor: colors.primary },
  segmentText: { color: colors.textSoft, fontWeight: '600', fontSize: 14 },
  segmentTextActive: { color: '#FFFFFF' },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
  },
  lockTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  lockDesc: { fontSize: 12, color: colors.textFaint, marginTop: 3, lineHeight: 17 },
  revokeSessionsBtn: {
    marginTop: 10,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  revokeSessionsText: { color: colors.textSoft, fontWeight: '600', fontSize: 14 },
  twoFABtnOn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 9,
    backgroundColor: colors.primary,
  },
  twoFABtnOnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  twoFABtnOff: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  twoFABtnOffText: { color: colors.danger, fontWeight: '700', fontSize: 13 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    paddingBottom: 36,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  modalTitle: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 16 },
  modalDesc: { fontSize: 13, color: colors.textSoft, marginBottom: 10, lineHeight: 18 },
  secretBox: {
    backgroundColor: colors.card,
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  secretText: { color: colors.text, fontSize: 16, fontWeight: '700', letterSpacing: 2, flex: 1 },
  copyBtn: {
    marginLeft: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.primary,
    borderRadius: 6,
  },
  copyBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  openAuthBtn: {
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginBottom: 16,
  },
  openAuthText: { color: colors.primary, fontWeight: '600', fontSize: 14 },
  codeInput: {
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    color: colors.text,
    fontSize: 24,
    textAlign: 'center',
    letterSpacing: 8,
    marginBottom: 16,
  },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  modalCancel: { backgroundColor: colors.card },
  modalCancelText: { color: colors.textSoft, fontWeight: '600', fontSize: 15 },
  modalConfirm: { backgroundColor: colors.primary },
  modalConfirmText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  auditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 6,
  },
  auditLabel: { fontSize: 14, color: colors.text, fontWeight: '600' },
  auditIp: { fontSize: 11, color: colors.textFaint, marginTop: 2 },
  auditTime: { fontSize: 12, color: colors.textFaint },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 8,
  },
  linkRowText: { fontSize: 15, color: colors.textSoft, fontWeight: '600' },
  linkRowChevron: { fontSize: 15, color: colors.textFaint },
  dangerZone: {
    marginTop: 28,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 14,
    padding: 16,
  },
  dangerTitle: { fontSize: 15, fontWeight: '700', color: colors.danger, marginBottom: 4 },
  dangerDesc: { fontSize: 12, color: colors.textFaint, lineHeight: 17, marginBottom: 14 },
  deleteBtn: {
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: colors.danger,
  },
  deleteBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  featureCheck: { color: colors.online, fontSize: 16, fontWeight: '800' },
  featureLabel: { fontSize: 14, color: colors.textSoft, flex: 1 },
  secondaryBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginBottom: 12,
  },
  secondaryBtnText: { color: colors.textSoft, fontWeight: '600', fontSize: 15 },
  logoutBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.danger,
  },
  logoutBtnText: { color: colors.danger, fontWeight: '700', fontSize: 15 },
});
