import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
  Alert,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import * as api from '../services/api';
import type { Account } from '../services/api';
import { sendLocalTestNotification } from '../services/notifications';
import { COLORS } from '../config';

export default function AccountScreen() {
  const { user, signOut } = useAuth();
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setAccount(await api.getAccount());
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

  const handleLogout = () => {
    Alert.alert('Déconnexion', 'Voulez-vous vous déconnecter ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Déconnexion', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  const openManage = () => {
    if (account?.manage_url) Linking.openURL(account.manage_url).catch(() => {});
  };

  const name = account?.user.name || user?.name || '';
  const email = account?.user.email || user?.email || '';
  const initial = (name || email || '?')[0]?.toUpperCase();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Compte</Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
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
            <View style={styles.planCard}>
              <View style={styles.planHeader}>
                <View>
                  <Text style={styles.planLabel}>Offre active</Text>
                  <Text style={styles.planName}>{account.plan.name}</Text>
                </View>
                <Text style={styles.planPrice}>{account.plan.price_label}</Text>
              </View>

              <Text style={styles.planUsage}>
                {account.site_count} / {account.plan.site_limit} site
                {account.plan.site_limit > 1 ? 's' : ''} surveillé
                {account.site_count > 1 ? 's' : ''}
              </Text>

              {account.subscription?.period_end_fr && (
                <View style={styles.subRow}>
                  <Text style={styles.subLabel}>Prochain paiement</Text>
                  <Text style={styles.subVal}>{account.subscription.period_end_fr}</Text>
                </View>
              )}
              {account.subscription?.card_last4 && (
                <View style={styles.subRow}>
                  <Text style={styles.subLabel}>Paiement</Text>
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

              <TouchableOpacity style={styles.manageBtn} onPress={openManage}>
                <Text style={styles.manageBtnText}>Gérer mon abonnement sur le web ↗</Text>
              </TouchableOpacity>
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

          {/* Actions */}
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => sendLocalTestNotification()}>
            <Text style={styles.secondaryBtnText}>Tester une notification</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <Text style={styles.logoutBtnText}>Se déconnecter</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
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
  scroll: { padding: 16, paddingBottom: 32 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 24 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: '#FFFFFF', fontWeight: '800', fontSize: 24 },
  name: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  email: { fontSize: 14, color: COLORS.textFaint, marginTop: 2 },
  planCard: { backgroundColor: COLORS.card, borderRadius: 14, padding: 18, marginBottom: 24 },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  planLabel: {
    fontSize: 11,
    color: COLORS.textFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  planName: { fontSize: 22, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  planPrice: { fontSize: 15, fontWeight: '700', color: COLORS.primary },
  planUsage: { fontSize: 14, color: COLORS.textSoft, marginBottom: 12 },
  subRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  subLabel: { fontSize: 13, color: COLORS.textFaint },
  subVal: { fontSize: 13, color: COLORS.textSoft, fontWeight: '600' },
  manageBtn: {
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: COLORS.primary,
  },
  manageBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginBottom: 12 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  featureCheck: { color: COLORS.online, fontSize: 16, fontWeight: '800' },
  featureLabel: { fontSize: 14, color: COLORS.textSoft, flex: 1 },
  secondaryBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  secondaryBtnText: { color: COLORS.textSoft, fontWeight: '600', fontSize: 15 },
  logoutBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.danger,
  },
  logoutBtnText: { color: COLORS.danger, fontWeight: '700', fontSize: 15 },
});
