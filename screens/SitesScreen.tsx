import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import * as api from '../services/api';
import type { Site } from '../services/api';
import { COLORS } from '../config';

const INTERVALS = [1, 2, 5, 10, 15, 30];

export default function SitesScreen() {
  const { user, signOut } = useAuth();
  const isFree = (user?.plan || 'free') === 'free';

  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);

  // Ajout
  const [addVisible, setAddVisible] = useState(false);
  const [newUrl, setNewUrl] = useState('');
  const [newName, setNewName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Réglages
  const [editSite, setEditSite] = useState<Site | null>(null);
  const [editName, setEditName] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editInterval, setEditInterval] = useState(30);
  const [editMaintenance, setEditMaintenance] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadSites = useCallback(async () => {
    try {
      const list = await api.getSites();
      if (mounted.current) setSites(list);
    } catch (e: any) {
      if (e?.status === 401) {
        await signOut();
        return;
      }
    } finally {
      if (mounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [signOut]);

  useEffect(() => {
    mounted.current = true;
    loadSites();
    const interval = setInterval(loadSites, 30000);
    return () => {
      mounted.current = false;
      clearInterval(interval);
    };
  }, [loadSites]);

  const handleAddSite = async () => {
    if (!newUrl.trim()) {
      Alert.alert('Adresse requise', "Renseignez l'adresse du site à surveiller.");
      return;
    }
    setSubmitting(true);
    try {
      await api.addSite(newUrl.trim(), newName.trim());
      setAddVisible(false);
      setNewUrl('');
      setNewName('');
      await loadSites();
    } catch (e: any) {
      Alert.alert('Erreur', e?.message || "Impossible d'ajouter le site.");
    } finally {
      setSubmitting(false);
    }
  };

  const openSettings = (site: Site) => {
    setEditSite(site);
    setEditName(site.name || '');
    setEditUrl(site.url);
    setEditInterval(site.check_interval || 30);
    setEditMaintenance(!!site.maintenance_mode);
  };

  const handleSave = async () => {
    if (!editSite) return;
    if (!editUrl.trim()) {
      Alert.alert('Adresse requise', "L'adresse du site est obligatoire.");
      return;
    }
    setSaving(true);
    try {
      await api.updateSite(editSite.id, {
        name: editName.trim(),
        url: editUrl.trim(),
        check_interval: editInterval,
        maintenance_mode: editMaintenance,
      });
      setEditSite(null);
      await loadSites();
    } catch (e: any) {
      Alert.alert('Erreur', e?.message || 'Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editSite) return;
    const site = editSite;
    Alert.alert(
      'Supprimer le site',
      `Arrêter la surveillance de « ${site.name || site.url} » ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.deleteSite(site.id);
              setEditSite(null);
              setSites((prev) => prev.filter((s) => s.id !== site.id));
            } catch (e: any) {
              Alert.alert('Erreur', e?.message || 'Suppression impossible.');
            }
          },
        },
      ]
    );
  };

  const renderSite = ({ item }: { item: Site }) => {
    const color =
      item.status === 'online'
        ? COLORS.online
        : item.status === 'offline'
        ? COLORS.offline
        : COLORS.unknown;
    const label =
      item.status === 'online'
        ? 'En ligne'
        : item.status === 'offline'
        ? 'Hors ligne'
        : 'En attente';

    return (
      <TouchableOpacity
        style={[styles.card, { borderLeftColor: color }]}
        onPress={() => openSettings(item)}
        activeOpacity={0.9}
      >
        <View style={styles.cardHeader}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.siteName} numberOfLines={1}>
              {item.name || item.url}
            </Text>
            <Text style={styles.siteUrl} numberOfLines={1}>
              {item.url}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: color }]}>
            <Text style={styles.badgeText}>{label}</Text>
          </View>
        </View>

        <View style={styles.metrics}>
          <Metric label="Dernière vérif." value={item.last_checked_at || '—'} />
          <Metric
            label="Disponibilité"
            value={item.uptime_pct !== null ? `${item.uptime_pct}%` : '—'}
            highlight={item.uptime_pct === 100}
          />
          <Metric
            label="Temps réponse"
            value={item.avg_response_ms !== null ? `${item.avg_response_ms} ms` : '—'}
          />
        </View>
        {item.maintenance_mode && (
          <Text style={styles.maintenanceTag}>🛠 Mode maintenance actif</Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Mes sites</Text>
        <Text style={styles.subtitle}>{sites.length} site(s) surveillé(s)</Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={sites}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderSite}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadSites();
              }}
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Aucun site</Text>
              <Text style={styles.emptyText}>
                Ajoutez un site pour démarrer la surveillance.
              </Text>
            </View>
          }
        />
      )}

      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => setAddVisible(true)}>
          <Text style={styles.primaryBtnText}>+ Ajouter un site</Text>
        </TouchableOpacity>
      </View>

      {/* ── Modale ajout ──────────────────────────────────────────────── */}
      <Modal
        visible={addVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Ajouter un site</Text>

            <Text style={styles.label}>Adresse du site</Text>
            <TextInput
              style={styles.input}
              placeholder="https://monsite.fr"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              value={newUrl}
              onChangeText={setNewUrl}
              editable={!submitting}
            />

            <Text style={styles.label}>Nom (optionnel)</Text>
            <TextInput
              style={styles.input}
              placeholder="Mon site"
              placeholderTextColor={COLORS.textMuted}
              value={newName}
              onChangeText={setNewName}
              editable={!submitting}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalCancel]}
                onPress={() => setAddVisible(false)}
                disabled={submitting}
              >
                <Text style={styles.modalCancelText}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalConfirm, submitting && { opacity: 0.6 }]}
                onPress={handleAddSite}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalConfirmText}>Ajouter</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modale réglages ───────────────────────────────────────────── */}
      <Modal
        visible={editSite !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEditSite(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalCard, { maxHeight: '88%' }]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>Réglages du site</Text>

              <Text style={styles.label}>Nom du site (facultatif)</Text>
              <TextInput
                style={styles.input}
                placeholder="Mon site"
                placeholderTextColor={COLORS.textMuted}
                value={editName}
                onChangeText={setEditName}
                editable={!saving}
              />

              <Text style={styles.label}>Adresse du site</Text>
              <TextInput
                style={styles.input}
                placeholder="https://monsite.fr"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                value={editUrl}
                onChangeText={setEditUrl}
                editable={!saving}
              />

              <Text style={styles.label}>Fréquence de vérification</Text>
              <View style={styles.intervalGrid}>
                {INTERVALS.map((val) => {
                  const locked = isFree && val !== 30;
                  const active = editInterval === val;
                  return (
                    <TouchableOpacity
                      key={val}
                      style={[
                        styles.intervalChip,
                        active && styles.intervalChipActive,
                        locked && styles.intervalChipLocked,
                      ]}
                      disabled={locked || saving}
                      onPress={() => setEditInterval(val)}
                    >
                      <Text
                        style={[
                          styles.intervalChipText,
                          active && styles.intervalChipTextActive,
                        ]}
                      >
                        {val} min{locked ? ' 🔒' : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {isFree && (
                <Text style={styles.hintUpgrade}>
                  Les intervalles courts (1 à 15 min) sont réservés aux offres Pro et Business.
                </Text>
              )}

              <View style={styles.maintenanceRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.maintenanceTitle}>Mode maintenance</Text>
                  <Text style={styles.maintenanceDesc}>
                    Suspend les vérifications et alertes pour ce site.
                  </Text>
                </View>
                <Switch
                  value={editMaintenance}
                  onValueChange={setEditMaintenance}
                  disabled={saving}
                  trackColor={{ false: COLORS.border, true: COLORS.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalCancel]}
                  onPress={() => setEditSite(null)}
                  disabled={saving}
                >
                  <Text style={styles.modalCancelText}>Annuler</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalConfirm, saving && { opacity: 0.6 }]}
                  onPress={handleSave}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalConfirmText}>Enregistrer</Text>
                  )}
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete} disabled={saving}>
                <Text style={styles.deleteBtnText}>Supprimer ce site</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function Metric({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, highlight && { color: COLORS.online }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.card,
  },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: 13, color: COLORS.textFaint, marginTop: 2 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 16, flexGrow: 1 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderLeftWidth: 4,
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  siteName: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginBottom: 3 },
  siteUrl: { fontSize: 13, color: COLORS.textFaint },
  badge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  metrics: { flexDirection: 'row', justifyContent: 'space-between' },
  metric: { flex: 1 },
  metricLabel: {
    fontSize: 10,
    color: COLORS.textFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  metricValue: { fontSize: 15, fontWeight: '700', color: COLORS.textSoft },
  maintenanceTag: { fontSize: 12, color: '#F59E0B', marginTop: 10, fontWeight: '600' },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 80 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  emptyText: { fontSize: 14, color: COLORS.textFaint, textAlign: 'center', paddingHorizontal: 32 },
  bottomBar: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.card,
  },
  primaryBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: COLORS.primary,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    paddingBottom: 36,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  modalTitle: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginBottom: 20 },
  label: { fontSize: 13, color: COLORS.textSoft, fontWeight: '600', marginBottom: 6 },
  input: {
    backgroundColor: COLORS.card,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    color: COLORS.text,
    marginBottom: 16,
    fontSize: 16,
  },
  intervalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  intervalChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  intervalChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  intervalChipLocked: { opacity: 0.45 },
  intervalChipText: { color: COLORS.textSoft, fontWeight: '600', fontSize: 14 },
  intervalChipTextActive: { color: '#FFFFFF' },
  hintUpgrade: { fontSize: 12, color: COLORS.textFaint, marginBottom: 16, lineHeight: 17 },
  maintenanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 14,
    marginTop: 8,
    marginBottom: 8,
  },
  maintenanceTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  maintenanceDesc: { fontSize: 12, color: COLORS.textFaint, marginTop: 2, lineHeight: 17 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  modalCancel: { backgroundColor: COLORS.card },
  modalCancelText: { color: COLORS.textSoft, fontWeight: '600', fontSize: 15 },
  modalConfirm: { backgroundColor: COLORS.primary },
  modalConfirmText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  deleteBtn: {
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.danger,
  },
  deleteBtnText: { color: COLORS.danger, fontWeight: '700', fontSize: 15 },
});
