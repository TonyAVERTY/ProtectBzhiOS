import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Animated,
} from 'react-native';
import Text from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import PageTransition from '../components/PageTransition';
import * as api from '../services/api';
import type { Overview } from '../services/api';
import { ThemeColors } from '../config';
import FadeInView from '../components/FadeInView';
import PulseDot from '../components/PulseDot';
import RollingNumber from '../components/RollingNumber';
import Shimmer from '../components/Shimmer';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import ErrorState from '../components/ErrorState';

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

/** Anime un nombre de 0 jusqu'à `target` (effet compteur). */
function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const anim = new Animated.Value(0);
    const id = anim.addListener((s) => setValue(Math.round(s.value)));
    Animated.timing(anim, { toValue: target, duration, useNativeDriver: false }).start();
    return () => {
      anim.removeListener(id);
      anim.stopAnimation();
    };
  }, [target, duration]);
  return value;
}

export default function OverviewScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const o = await api.getOverview();
      setData(o);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useAutoRefresh(load);

  const firstName = (user?.name || '').trim().split(' ')[0] || '';
  const planName = PLAN_NAMES[user?.plan || 'free'] || 'Gratuit';
  const animatedScore = useCountUp(data?.health_score ?? 0);
  const cOnline = useCountUp(data?.online ?? 0, 700);
  const cAvg = useCountUp(data?.avg_response_ms ?? 0, 800);

  const isPaidPlan = (user?.plan || 'free') !== 'free';
  const planAccent = user?.plan === 'enterprise' ? '#FBBF24' : '#60A5FA';

  if (loading) {
    return (
      <PageTransition style={{ flex: 1 }}>
        <SafeAreaView style={styles.container} edges={['top']}>
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        </SafeAreaView>
      </PageTransition>
    );
  }

  if (error && !data) {
    return (
      <PageTransition style={{ flex: 1 }}>
        <SafeAreaView style={styles.container} edges={['top']}>
          <ErrorState onRetry={load} />
        </SafeAreaView>
      </PageTransition>
    );
  }

  const o = data;
  const healthColor =
    !o || o.health_score === 100
      ? colors.online
      : o.offline > 0
      ? colors.offline
      : '#F59E0B';

  return (
    <PageTransition style={{ flex: 1 }}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView
          contentContainerStyle={styles.scroll}
        >
        <Text style={styles.greeting}>
          {greeting()}
          {firstName ? `, ${firstName}` : ''}
        </Text>
        <Text style={styles.subtitle}>{"Votre surveillance en un coup d'œil"}</Text>

        {!o || o.total_sites === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Aucun site surveillé</Text>
            <Text style={styles.emptyText}>
              Ajoutez un site depuis l'onglet « Sites » pour démarrer la surveillance.
            </Text>
          </View>
        ) : (
          <FadeInView>
            {/* Bannière de santé */}
            <View style={[styles.healthBanner, { borderLeftColor: healthColor }]}>
              <View style={[styles.healthScore, { borderColor: healthColor }]}>
                <Text style={[styles.healthPct, { color: healthColor }]}>
                  {animatedScore}%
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
                styles={styles}
                value={`${cOnline}/${o.total_sites}`}
                label="Sites en ligne"
                color={o.online === o.total_sites ? colors.online : o.offline > 0 ? colors.offline : '#F59E0B'}
              />
              <View style={styles.kpiCard}>
                <RollingNumber value={o.checks_today} fontSize={22} fontWeight="800" color={colors.primary} />
                <View style={styles.liveRow}>
                  <PulseDot color={colors.online} size={6} />
                  <Text style={styles.kpiLabel}>Vérifs en direct</Text>
                </View>
              </View>
              <Kpi
                styles={styles}
                value={o.avg_response_ms > 0 ? `${cAvg} ms` : '—'}
                label="Temps réponse moyen"
                color={o.avg_response_ms === 0 ? colors.textMuted : o.avg_response_ms < 500 ? colors.online : o.avg_response_ms < 1500 ? '#F59E0B' : colors.offline}
              />
              <View
                style={[
                  styles.kpiCard,
                  isPaidPlan && { borderWidth: 1, borderColor: planAccent + '66', overflow: 'hidden' },
                ]}
              >
                {isPaidPlan && <Shimmer tint={planAccent + '55'} />}
                <Text
                  style={[styles.kpiValue, { color: isPaidPlan ? planAccent : '#8B5CF6' }]}
                  numberOfLines={1}
                >
                  {planName}
                </Text>
                <Text style={styles.kpiLabel}>Offre active</Text>
              </View>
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
                      ? colors.online
                      : ev.status === 'offline'
                      ? colors.offline
                      : colors.unknown;
                  return (
                    <View key={i} style={styles.activityRow}>
                      <PulseDot color={c} size={10} />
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
          </FadeInView>
        )}
        </ScrollView>
      </SafeAreaView>
    </PageTransition>
  );
}

function Kpi({
  value,
  label,
  color,
  styles,
}: {
  value: string;
  label: string;
  color: string;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <View style={styles.kpiCard}>
      <Text style={[styles.kpiValue, { color }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { padding: 16, paddingBottom: 32 },
  greeting: { fontSize: 26, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 14, color: colors.textFaint, marginTop: 2, marginBottom: 20 },
  emptyCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 24,
    marginTop: 20,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 6 },
  emptyText: { fontSize: 14, color: colors.textFaint, lineHeight: 20 },
  healthBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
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
  healthLabel: { fontSize: 16, fontWeight: '700', color: colors.text },
  healthSub: { fontSize: 13, color: colors.textFaint, marginTop: 3 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 4 },
  kpiCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
    flexBasis: '47%',
    flexGrow: 1,
  },
  kpiValue: { fontSize: 22, fontWeight: '800' },
  kpiLabel: {
    fontSize: 11,
    color: colors.textFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginTop: 4,
  },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  alert: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.3)',
    padding: 16,
    marginTop: 12,
  },
  alertTitle: { fontSize: 15, fontWeight: '700', color: colors.offline, marginBottom: 4 },
  alertText: { fontSize: 13, color: colors.textSoft, lineHeight: 19 },
  section: { marginTop: 24 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 12 },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    gap: 12,
  },
  activityDot: { width: 10, height: 10, borderRadius: 5 },
  activitySite: { fontSize: 14, fontWeight: '600', color: colors.text },
  activityStatus: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  activityTime: { fontSize: 12, color: colors.textFaint },
});
