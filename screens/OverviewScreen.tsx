import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import * as api from '../services/api';
import type { Overview } from '../services/api';
import { COLORS } from '../config';

const PLAN_NAMES: Record<string, string> = {
  free: 'Gratuit',
  pro: 'Pro',
  enterprise: 'Business',
};

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bonjour';
  if (h < 18) return 'Bon après-midi';
  return 'Bonsoir';
}

export default function OverviewScreen() {
  const { user } = useAuth();
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const o = await api.getOverview();
      setData(o);
    } catch {
      // Erreur silencieuse : on garde l'écran précédent.
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 30000);
    return () => clearInterval(interval);
  }, [load]);

  const firstName = (user?.name || '').trim().split(' ')[0] || '';
  const planName = PLAN_NAMES[user?.plan || 'free'] || 'Gratuit';

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const o = data;
  const healthColor =
    !o || o.health_score === 100
      ? COLORS.online
      : o.offline > 0
      ? COLORS.offline
      : '#F59E0B';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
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
        <Text style={styles.greeting}>
          {greeting()}
          {firstName ? `, ${firstName}` : ''}
        </Text>
        <Text style={styles.subtitle}>Votre surveillance en un coup d'œil</Text>

        {!o || o.total_sites === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Aucun site surveillé</Text>
            <Text style={styles.emptyText}>
              Ajoutez un site depuis l'onglet « Sites » pour démarrer la surveillance.
            </Text>
          </View>
        ) : (
          <>
            {/* Bannière de santé */}
            <View style={[styles.healthBanner, { borderLeftColor: healthColor }]}>
              <View style={[styles.healthScore, { borderColor: healthColor }]}>
                <Text style={[styles.healthPct, { color: healthColor }]}>
                  {o.health_score}%
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.healthLabel}>
                  {o.health_score === 100
                    ? 'Tout est opérationnel'
                    : o.offline > 0
                    ? `${o.offline} site(s) hors ligne`
                    : 'En surveillance'}
                </Text>
                <Text style={styles.healthSub}>
                  {o.total_sites} site{o.total_sites > 1 ? 's' : ''} · {o.checks_today}{' '}
                  vérification{o.checks_today > 1 ? 's' : ''} aujourd'hui
                </Text>
              </View>
            </View>

            {/* KPI */}
            <View style={styles.kpiGrid}>
              <Kpi
                value={`${o.online}/${o.total_sites}`}
                label="Sites en ligne"
                color={o.online === o.total_sites ? COLORS.online : o.offline > 0 ? COLORS.offline : '#F59E0B'}
              />
              <Kpi value={String(o.checks_today)} label="Vérifs aujourd'hui" color={COLORS.primary} />
              <Kpi
                value={o.avg_response_ms > 0 ? `${o.avg_response_ms} ms` : '—'}
                label="Temps réponse moyen"
                color={o.avg_response_ms === 0 ? COLORS.textMuted : o.avg_response_ms < 500 ? COLORS.online : o.avg_response_ms < 1500 ? '#F59E0B' : COLORS.offline}
              />
              <Kpi value={planName} label="Offre active" color="#8B5CF6" />
            </View>

            {/* Alerte hors ligne */}
            {o.offline > 0 && (
              <View style={styles.alert}>
                <Text style={styles.alertTitle}>
                  {o.offline} site{o.offline > 1 ? 's' : ''} hors ligne
                </Text>
                <Text style={styles.alertText}>
                  Vérifiez votre hébergeur ou contactez votre prestataire web.
                </Text>
              </View>
            )}

            {/* Activité récente */}
            {o.recent_activity.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Activité récente</Text>
                {o.recent_activity.map((ev, i) => {
                  const c =
                    ev.status === 'online'
                      ? COLORS.online
                      : ev.status === 'offline'
                      ? COLORS.offline
                      : COLORS.unknown;
                  return (
                    <View key={i} style={styles.activityRow}>
                      <View style={[styles.activityDot, { backgroundColor: c }]} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.activitySite} numberOfLines={1}>
                          {ev.name || ev.url}
                        </Text>
                        <Text style={[styles.activityStatus, { color: c }]}>
                          {ev.status === 'online' ? 'En ligne' : ev.status === 'offline' ? 'Hors ligne' : 'En attente'}
                          {ev.response_time_ms ? ` · ${ev.response_time_ms} ms` : ''}
                        </Text>
                      </View>
                      <Text style={styles.activityTime}>{ev.time_ago}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Kpi({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <View style={styles.kpiCard}>
      <Text style={[styles.kpiValue, { color }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16, paddingBottom: 32 },
  greeting: { fontSize: 26, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: 14, color: COLORS.textFaint, marginTop: 2, marginBottom: 20 },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 24,
    marginTop: 20,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  emptyText: { fontSize: 14, color: COLORS.textFaint, lineHeight: 20 },
  healthBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderLeftWidth: 4,
    padding: 16,
    marginBottom: 16,
    gap: 14,
  },
  healthScore: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  healthPct: { fontSize: 15, fontWeight: '800' },
  healthLabel: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  healthSub: { fontSize: 13, color: COLORS.textFaint, marginTop: 3 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 4 },
  kpiCard: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 16,
    flexBasis: '47%',
    flexGrow: 1,
  },
  kpiValue: { fontSize: 22, fontWeight: '800' },
  kpiLabel: {
    fontSize: 11,
    color: COLORS.textFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginTop: 4,
  },
  alert: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.3)',
    padding: 16,
    marginTop: 12,
  },
  alertTitle: { fontSize: 15, fontWeight: '700', color: COLORS.offline, marginBottom: 4 },
  alertText: { fontSize: 13, color: COLORS.textSoft, lineHeight: 19 },
  section: { marginTop: 24 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text, marginBottom: 12 },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    gap: 12,
  },
  activityDot: { width: 10, height: 10, borderRadius: 5 },
  activitySite: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  activityStatus: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  activityTime: { fontSize: 12, color: COLORS.textFaint },
});
