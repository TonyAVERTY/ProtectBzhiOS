import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  Share,
  Switch,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Text from '../components/Text';
import TextInput from '../components/TextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as api from '../services/api';
import type { Team, TeamMember, MemberAlerts } from '../services/api';
import PageTransition from '../components/PageTransition';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { ThemeColors } from '../config';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import ErrorState from '../components/ErrorState';

export default function TeamScreen() {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [team, setTeam] = useState<Team | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [email, setEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [editAlerts, setEditAlerts] = useState<MemberAlerts>({
    offline: true,
    online: false,
    ssl: true,
    domain: true,
  });
  const [savingAlerts, setSavingAlerts] = useState(false);

  const toggleAlerts = (m: TeamMember) => {
    if (expanded === m.id) {
      setExpanded(null);
      return;
    }
    setEditAlerts(m.alerts);
    setExpanded(m.id);
  };

  const saveAlerts = async (memberId: number) => {
    setSavingAlerts(true);
    try {
      await api.updateMemberAlerts(memberId, editAlerts);
      setExpanded(null);
      await load();
      showToast('Préférences enregistrées', 'success');
    } catch (e: any) {
      showToast(e?.message || 'Enregistrement impossible.', 'error');
    } finally {
      setSavingAlerts(false);
    }
  };

  const load = useCallback(async () => {
    try {
      setTeam(await api.getTeam());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useAutoRefresh(load);

  const handleInvite = async () => {
    if (!email.trim()) {
      Alert.alert('Email requis', "Renseignez l'adresse email à inviter.");
      return;
    }
    setInviting(true);
    try {
      const res = await api.inviteMember(email.trim());
      setEmail('');
      await load();
      showToast(res.message || 'Invitation envoyée', 'success');
    } catch (e: any) {
      showToast(e?.message || "L'invitation a échoué.", 'error');
    } finally {
      setInviting(false);
    }
  };

  const handleRevoke = (member: TeamMember) => {
    Alert.alert("Révoquer l'accès", `Retirer l'accès de ${member.email} ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Révoquer',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.revokeMember(member.id);
            setTeam((prev) =>
              prev ? { ...prev, members: prev.members.filter((m) => m.id !== member.id) } : prev
            );
            showToast('Accès retiré', 'success');
          } catch (e: any) {
            showToast(e?.message || 'Révocation impossible.', 'error');
          }
        },
      },
    ]);
  };

  const shareLink = (member: TeamMember) => {
    Share.share({
      message: `Rejoignez mon tableau de bord SecureBzh : ${member.invite_link}`,
    }).catch(() => {});
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (error && !team) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ErrorState onRetry={load} />
      </SafeAreaView>
    );
  }

  // Mur d'upgrade pour les plans sans multi-utilisateurs
  if (team && !team.can_invite) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <Text style={styles.title}>Équipe</Text>
        </View>
        <View style={styles.wall}>
          <Text style={styles.wallEmoji}>👥</Text>
          <Text style={styles.wallTitle}>{"Gestion d'équipe"}</Text>
          <Text style={styles.wallText}>
            Invitez vos collaborateurs ou clients à consulter votre tableau de bord en lecture
            seule. Disponible avec l'offre Business.
          </Text>
          <Text style={styles.wallHint}>
            Gérez votre abonnement depuis l'onglet « Compte ».
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <PageTransition style={{ flex: 1 }}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
        <Text style={styles.title}>Équipe</Text>
        <Text style={styles.subtitle}>Accès en lecture seule pour vos collaborateurs</Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {/* Inviter */}
          <View style={styles.inviteCard}>
            <Text style={styles.inviteTitle}>Inviter un collaborateur</Text>
            <Text style={styles.inviteDesc}>
              Il recevra un lien pour accéder à votre tableau de bord en lecture seule.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="collaborateur@exemple.fr"
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
              editable={!inviting}
            />
            <TouchableOpacity
              style={[styles.inviteBtn, inviting && { opacity: 0.6 }]}
              onPress={handleInvite}
              disabled={inviting}
            >
              {inviting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.inviteBtnText}>Inviter</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Membres */}
          <Text style={styles.sectionTitle}>
            Membres invités {team ? `(${team.members.length})` : ''}
          </Text>

          {team && team.members.length === 0 ? (
            <Text style={styles.emptyText}>{"Aucun collaborateur invité pour l'instant."}</Text>
          ) : (
            team?.members.map((m) => (
              <View key={m.id} style={styles.memberBlock}>
                <View style={styles.memberRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{(m.name || m.email)[0]?.toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {m.name || m.email}
                    </Text>
                    <Text style={styles.memberEmail} numberOfLines={1}>
                      {m.accepted ? `Actif · rejoint ${m.joined_ago}` : 'En attente'}
                    </Text>
                  </View>
                  {!m.accepted && (
                    <TouchableOpacity style={styles.linkBtn} onPress={() => shareLink(m)}>
                      <Text style={styles.linkBtnText}>Lien</Text>
                    </TouchableOpacity>
                  )}
                  {m.accepted && (
                    <TouchableOpacity style={styles.linkBtn} onPress={() => toggleAlerts(m)}>
                      <Text style={styles.linkBtnText}>Alertes</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.revokeBtn} onPress={() => handleRevoke(m)}>
                    <Text style={styles.revokeBtnText}>Retirer</Text>
                  </TouchableOpacity>
                </View>

                {expanded === m.id && (
                  <View style={styles.alertsPanel}>
                    <Text style={styles.alertsPanelTitle}>Alertes reçues par ce membre</Text>
                    <AlertToggle
                      styles={styles}
                      colors={colors}
                      label="Site hors ligne"
                      value={editAlerts.offline}
                      onChange={(v) => setEditAlerts((a) => ({ ...a, offline: v }))}
                    />
                    <AlertToggle
                      styles={styles}
                      colors={colors}
                      label="Site rétabli"
                      value={editAlerts.online}
                      onChange={(v) => setEditAlerts((a) => ({ ...a, online: v }))}
                    />
                    <AlertToggle
                      styles={styles}
                      colors={colors}
                      label="Expiration SSL"
                      value={editAlerts.ssl}
                      onChange={(v) => setEditAlerts((a) => ({ ...a, ssl: v }))}
                    />
                    <AlertToggle
                      styles={styles}
                      colors={colors}
                      label="Expiration domaine"
                      value={editAlerts.domain}
                      onChange={(v) => setEditAlerts((a) => ({ ...a, domain: v }))}
                    />
                    <TouchableOpacity
                      style={[styles.savePrefsBtn, savingAlerts && { opacity: 0.6 }]}
                      onPress={() => saveAlerts(m.id)}
                      disabled={savingAlerts}
                    >
                      {savingAlerts ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.savePrefsBtnText}>Enregistrer</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}

          <Text style={styles.note}>
            Les membres invités ont accès en lecture seule : ils voient vos sites et alertes, mais
            ne peuvent rien modifier.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </PageTransition>
  );
}

function AlertToggle({
  styles,
  colors,
  label,
  value,
  onChange,
}: {
  styles: ReturnType<typeof makeStyles>;
  colors: ThemeColors;
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor="#FFFFFF"
      />
    </View>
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
  subtitle: { fontSize: 13, color: colors.textFaint, marginTop: 2 },
  scroll: { padding: 16, paddingBottom: 32 },
  inviteCard: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 24 },
  inviteTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 4 },
  inviteDesc: { fontSize: 13, color: colors.textFaint, marginBottom: 14, lineHeight: 18 },
  input: {
    backgroundColor: colors.bg,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    color: colors.text,
    fontSize: 16,
    marginBottom: 12,
  },
  inviteBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  inviteBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 12 },
  emptyText: { fontSize: 14, color: colors.textFaint },
  memberBlock: { marginBottom: 8 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  alertsPanel: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 2,
    padding: 14,
  },
  alertsPanelTitle: { fontSize: 13, fontWeight: '700', color: colors.text, marginBottom: 8 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  toggleLabel: { fontSize: 14, color: colors.textSoft },
  savePrefsBtn: {
    marginTop: 12,
    backgroundColor: colors.primary,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  savePrefsBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  memberName: { fontSize: 14, fontWeight: '600', color: colors.text },
  memberEmail: { fontSize: 12, color: colors.textFaint, marginTop: 2 },
  linkBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: colors.border,
  },
  linkBtnText: { color: colors.textSoft, fontSize: 12, fontWeight: '600' },
  revokeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  revokeBtnText: { color: colors.danger, fontSize: 12, fontWeight: '600' },
  note: { fontSize: 12, color: colors.textFaint, marginTop: 20, lineHeight: 18 },
  wall: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  wallEmoji: { fontSize: 48, marginBottom: 16 },
  wallTitle: { fontSize: 22, fontWeight: '800', color: colors.text, marginBottom: 12 },
  wallText: { fontSize: 15, color: colors.textSoft, textAlign: 'center', lineHeight: 22 },
  wallHint: { fontSize: 13, color: colors.textFaint, textAlign: 'center', marginTop: 16 },
});
