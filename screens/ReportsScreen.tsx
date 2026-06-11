import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Share,
} from 'react-native';
import Text from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import PageTransition from '../components/PageTransition';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { ThemeColors } from '../config';
import * as api from '../services/api';
import type { ReportSite, ReportPeriod } from '../services/api';
import FadeInView from '../components/FadeInView';
import PulseDot from '../components/PulseDot';
import ErrorState from '../components/ErrorState';
import { useAutoRefresh } from '../hooks/useAutoRefresh';

const PERIODS: ReportPeriod[] = [7, 30, 90];

function uptimeColor(c: ThemeColors, pct: number | null): string {
  if (pct === null) return c.textFaint;
  if (pct >= 99.5) return c.online;
  if (pct >= 97) return '#F59E0B';
  return c.offline;
}

export default function ReportsScreen() {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [reports, setReports] = useState<ReportSite[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<ReportPeriod>(30);
  const [siteFilter, setSiteFilter] = useState<number | null>(null);

  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      setReports(await api.getReports(period));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useAutoRefresh(load);

  const exportCsv = async () => {
    if (reports.length === 0) {
      showToast('Aucune donnée à exporter.', 'info');
      return;
    }
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Site', 'URL', 'Statut', 'Disponibilité %', 'Moy (ms)', 'Min (ms)', 'Max (ms)', 'Incidents', 'Contrôles'];
    const lines = reports.map((r) =>
      [r.name || r.url, r.url, r.status, r.uptime_pct ?? '', r.rt_avg, r.rt_min, r.rt_max, r.incident_count, r.total_checks]
        .map(esc)
        .join(',')
    );
    const csv = [header.map(esc).join(','), ...lines].join('\n');
    try {
      await Share.share({ title: `Rapport SecureBzh (${period} jours)`, message: csv });
    } catch {
      // partage annulé
    }
  };

  const statusColor = (s: string) =>
    s === 'online' ? colors.online : s === 'offline' ? colors.offline : colors.unknown;

  const filtered = siteFilter == null ? reports : reports.filter((r) => r.id === siteFilter);

  return (
    <PageTransition style={{ flex: 1 }}>
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
        <Text style={styles.title}>Rapports</Text>
        <Text style={styles.subtitle}>Disponibilité, performance et incidents</Text>
      </View>

      {/* Filtres */}
      <View style={styles.filters}>
        <View style={styles.segment}>
          {PERIODS.map((p) => {
            const active = period === p;
            return (
              <TouchableOpacity
                key={p}
                style={[styles.segmentItem, active && styles.segmentItemActive]}
                onPress={() => setPeriod(p)}
                activeOpacity={0.85}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {p} jours
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {reports.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            <Chip
              styles={styles}
              label="Tous les sites"
              active={siteFilter == null}
              onPress={() => setSiteFilter(null)}
            />
            {reports.map((r) => (
              <Chip
                styles={styles}
                key={r.id}
                label={r.name || r.url}
                active={siteFilter === r.id}
                onPress={() => setSiteFilter(r.id)}
              />
            ))}
          </ScrollView>
        )}

        {reports.length > 0 && (
          <TouchableOpacity style={styles.exportBtn} onPress={exportCsv} activeOpacity={0.85}>
            <Text style={styles.exportBtnText}>⬇ Exporter en CSV</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : error && reports.length === 0 ? (
        <ErrorState onRetry={load} />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          {filtered.length === 0 ? (
            <Text style={styles.empty}>
              Aucune donnée pour ce filtre. Ajoutez un site et laissez la surveillance tourner.
            </Text>
          ) : (
            filtered.map((r, i) => (
              <FadeInView key={r.id} delay={Math.min(i, 8) * 50}>
                <View style={styles.card}>
                  <View style={styles.cardHead}>
                    <PulseDot color={statusColor(r.status)} size={9} />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.siteName} numberOfLines={1}>
                        {r.name || r.url}
                      </Text>
                      <Text style={styles.siteUrl} numberOfLines={1}>
                        {r.url}
                      </Text>
                    </View>
                  </View>

                  {/* Disponibilité période */}
                  <View style={styles.uptimeBlock}>
                    <Text style={[styles.uptimeVal, { color: uptimeColor(colors, r.uptime_pct) }]}>
                      {r.uptime_pct === null ? '—' : `${r.uptime_pct}%`}
                    </Text>
                    <Text style={styles.uptimeLabel}>Disponibilité sur {period} jours</Text>
                  </View>

                  {/* Temps de réponse */}
                  <View style={styles.statsRow}>
                    <Stat styles={styles} label="Moy." value={r.rt_avg ? `${r.rt_avg} ms` : '—'} />
                    <Stat styles={styles} label="Min." value={r.rt_min ? `${r.rt_min} ms` : '—'} />
                    <Stat styles={styles} label="Max." value={r.rt_max ? `${r.rt_max} ms` : '—'} />
                    <Stat styles={styles} label="Contrôles" value={String(r.total_checks)} />
                  </View>

                  {/* Incidents */}
                  <View style={styles.incidentHeader}>
                    <Text style={styles.incidentTitle}>Incidents ({period} j)</Text>
                    <View
                      style={[
                        styles.incidentBadge,
                        { backgroundColor: r.incident_count > 0 ? colors.offline : colors.online },
                      ]}
                    >
                      <Text style={styles.incidentBadgeText}>{r.incident_count}</Text>
                    </View>
                  </View>

                  {r.incidents.length === 0 ? (
                    <Text style={styles.noIncident}>Aucun incident — tout roule. 🎉</Text>
                  ) : (
                    r.incidents.slice(0, 8).map((inc, idx) => (
                      <View key={idx} style={styles.incidentRow}>
                        <View style={[styles.incidentDot, { backgroundColor: colors.offline }]} />
                        <Text style={styles.incidentText} numberOfLines={1}>
                          {inc.http_code ? `Erreur ${inc.http_code}` : inc.error || 'Hors ligne'}
                        </Text>
                        <Text style={styles.incidentTime}>{inc.time_ago}</Text>
                      </View>
                    ))
                  )}
                </View>
              </FadeInView>
            ))
          )}
        </ScrollView>
      )}
      </SafeAreaView>
    </PageTransition>
  );
}

function Chip({
  styles,
  label,
  active,
  onPress,
}: {
  styles: ReturnType<typeof makeStyles>;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.chip, active && styles.chipActive]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function Stat({
  styles,
  label,
  value,
}: {
  styles: ReturnType<typeof makeStyles>;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statVal}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 10,
    },
    title: { fontSize: 24, fontWeight: '800', color: colors.text },
    subtitle: { fontSize: 13, color: colors.textFaint, marginTop: 2 },
    filters: {
      paddingHorizontal: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.card,
    },
    segment: {
      flexDirection: 'row',
      backgroundColor: colors.card,
      borderRadius: 12,
      padding: 4,
      gap: 4,
    },
    segmentItem: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
    segmentItemActive: { backgroundColor: colors.primary },
    segmentText: { color: colors.textSoft, fontWeight: '600', fontSize: 13 },
    segmentTextActive: { color: '#FFFFFF' },
    chipsRow: { gap: 8, paddingTop: 10, paddingRight: 8 },
    exportBtn: {
      marginTop: 12,
      alignSelf: 'flex-start',
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    exportBtnText: { color: colors.textSoft, fontWeight: '600', fontSize: 13 },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      maxWidth: 160,
    },
    chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    chipText: { color: colors.textSoft, fontWeight: '600', fontSize: 13 },
    chipTextActive: { color: '#FFFFFF' },
    scroll: { padding: 16, paddingBottom: 32 },
    empty: {
      fontSize: 14,
      color: colors.textFaint,
      textAlign: 'center',
      marginTop: 40,
      paddingHorizontal: 24,
      lineHeight: 20,
    },
    card: { backgroundColor: colors.card, borderRadius: 14, padding: 16, marginBottom: 12 },
    cardHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
    siteName: { fontSize: 16, fontWeight: '700', color: colors.text },
    siteUrl: { fontSize: 12, color: colors.textFaint, marginTop: 2 },
    uptimeBlock: { alignItems: 'center', marginBottom: 16 },
    uptimeVal: { fontSize: 34, fontWeight: '800' },
    uptimeLabel: {
      fontSize: 11,
      color: colors.textFaint,
      fontWeight: '600',
      textTransform: 'uppercase',
      marginTop: 2,
    },
    statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
    stat: { alignItems: 'center', flex: 1 },
    statVal: { fontSize: 14, fontWeight: '700', color: colors.textSoft },
    statLabel: {
      fontSize: 10,
      color: colors.textFaint,
      fontWeight: '600',
      textTransform: 'uppercase',
      marginTop: 3,
    },
    incidentHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    incidentTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
    incidentBadge: {
      minWidth: 24,
      height: 24,
      borderRadius: 12,
      paddingHorizontal: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    incidentBadgeText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
    noIncident: { fontSize: 13, color: colors.textFaint },
    incidentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
    incidentDot: { width: 8, height: 8, borderRadius: 4 },
    incidentText: { flex: 1, fontSize: 13, color: colors.textSoft },
    incidentTime: { fontSize: 12, color: colors.textFaint },
  });
