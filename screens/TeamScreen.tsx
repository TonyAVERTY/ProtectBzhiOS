import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  RefreshControl,
  Share,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as api from '../services/api';
import type { Team, TeamMember } from '../services/api';
import { COLORS } from '../config';

export default function TeamScreen() {
  const [team, setTeam] = useState<Team | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [email, setEmail] = useState('');
  const [inviting, setInviting] = useState(false);

  const load = useCallback(async () => {
    try {
      setTeam(await api.getTeam());
    } catch {
      // silencieux
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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
      Alert.alert('Invitation envoyée', res.message);
    } catch (e: any) {
      Alert.alert('Erreur', e?.message || "L'invitation a échoué.");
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
          } catch (e: any) {
            Alert.alert('Erreur', e?.message || 'Révocation impossible.');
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
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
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
          <Text style={styles.wallTitle}>Gestion d'équipe</Text>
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
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={COLORS.primary}
            />
          }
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
              placeholderTextColor={COLORS.textMuted}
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
            <Text style={styles.emptyText}>Aucun collaborateur invité pour l'instant.</Text>
          ) : (
            team?.members.map((m) => (
              <View key={m.id} style={styles.memberRow}>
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
                <TouchableOpacity style={styles.revokeBtn} onPress={() => handleRevoke(m)}>
                  <Text style={styles.revokeBtnText}>Retirer</Text>
                </TouchableOpacity>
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
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.card,
  },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: 13, color: COLORS.textFaint, marginTop: 2 },
  scroll: { padding: 16, paddingBottom: 32 },
  inviteCard: { backgroundColor: COLORS.card, borderRadius: 14, padding: 16, marginBottom: 24 },
  inviteTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginBottom: 4 },
  inviteDesc: { fontSize: 13, color: COLORS.textFaint, marginBottom: 14, lineHeight: 18 },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    color: COLORS.text,
    fontSize: 16,
    marginBottom: 12,
  },
  inviteBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  inviteBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginBottom: 12 },
  emptyText: { fontSize: 14, color: COLORS.textFaint },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  memberName: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  memberEmail: { fontSize: 12, color: COLORS.textFaint, marginTop: 2 },
  linkBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: COLORS.border,
  },
  linkBtnText: { color: COLORS.textSoft, fontSize: 12, fontWeight: '600' },
  revokeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.danger,
  },
  revokeBtnText: { color: COLORS.danger, fontSize: 12, fontWeight: '600' },
  note: { fontSize: 12, color: COLORS.textFaint, marginTop: 20, lineHeight: 18 },
  wall: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  wallEmoji: { fontSize: 48, marginBottom: 16 },
  wallTitle: { fontSize: 22, fontWeight: '800', color: COLORS.text, marginBottom: 12 },
  wallText: { fontSize: 15, color: COLORS.textSoft, textAlign: 'center', lineHeight: 22 },
  wallHint: { fontSize: 13, color: COLORS.textFaint, textAlign: 'center', marginTop: 16 },
});
