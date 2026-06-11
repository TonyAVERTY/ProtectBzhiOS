import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Platform,
  ScrollView,
  Switch,
  Dimensions,
} from 'react-native';
import Text from '../components/Text';
import TextInput from '../components/TextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRoute, useNavigation } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import PageTransition from '../components/PageTransition';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import * as api from '../services/api';
import type { Site, SiteDetail } from '../services/api';
import ResponseChart from '../components/ResponseChart';
import { ThemeColors } from '../config';
import FadeInView from '../components/FadeInView';
import PressableScale from '../components/PressableScale';
import DraggableList from '../components/DraggableList';
import BottomSheet from '../components/BottomSheet';
import { getPinnedIds, togglePin, unpin, syncWidget, MAX_PINS } from '../services/widget';
import PulseDot from '../components/PulseDot';
import ErrorState from '../components/ErrorState';
import { useAutoRefresh } from '../hooks/useAutoRefresh';

const INTERVALS = [1, 2, 5, 10, 15, 30];

// Hauteur max des feuilles modales, en VALEUR ABSOLUE (les % ne se résolvent
// pas dans le wrapper du BottomSheet) → le ScrollView interne reste borné
// et les boutons d'action restent toujours visibles/atteignables.
const SHEET_MAX_HEIGHT = Math.round(Dimensions.get('window').height * 0.85);

export default function SitesScreen() {
  const { user, signOut } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const route = useRoute();
  const navigation = useNavigation();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const isFree = (user?.plan || 'free') === 'free';

  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState(false);
  const [pinnedIds, setPinnedIds] = useState<number[]>([]);
  const mounted = useRef(true);

  // Ajout
  const [addVisible, setAddVisible] = useState(false);
  const [newUrl, setNewUrl] = useState('');
  const [newName, setNewName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Détail
  const [detailSite, setDetailSite] = useState<Site | null>(null);
  const [detailData, setDetailData] = useState<SiteDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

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
      if (mounted.current) {
        setSites(list);
        setError(false);
      }
    } catch (e: any) {
      if (e?.status === 401) {
        await signOut();
        return;
      }
      if (mounted.current) setError(true);
    } finally {
      if (mounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [signOut]);

  // Charger les sites épinglés (widget) au montage.
  useEffect(() => {
    getPinnedIds().then(setPinnedIds).catch(() => {});
  }, []);

  // Re-synchroniser le widget dès que les sites ou les épingles changent.
  useEffect(() => {
    if (sites.length > 0) syncWidget(sites);
  }, [sites, pinnedIds]);

  const handleTogglePin = async (site: Site) => {
    const { ids, limited } = await togglePin(site.id);
    if (limited) {
      showToast(`Maximum ${MAX_PINS} sites dans le widget.`, 'info');
      return;
    }
    setPinnedIds(ids);
    showToast(
      ids.includes(site.id) ? 'Ajouté au widget' : 'Retiré du widget',
      'success'
    );
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useAutoRefresh(loadSites);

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
      showToast('Site ajouté à la surveillance', 'success');
    } catch (e: any) {
      const msg = e?.message || '';
      // Limite de l'offre atteinte : message clair, sans lien d'achat (App Store 3.1.1).
      if (e?.status === 403 || /limite|limit|maximum|offre|plan/i.test(msg)) {
        showToast("Limite de votre offre atteinte : impossible d'ajouter un site supplémentaire.", 'info');
      } else {
        showToast(msg || "Impossible d'ajouter le site.", 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Validation d'un nouvel ordre complet issu du glisser-déposer.
  const handleReorder = async (next: Site[]) => {
    setSites(next); // optimiste
    try {
      await api.reorderSites(next.map((s) => s.id));
    } catch {
      showToast('Réordonnancement impossible.', 'error');
      await loadSites();
    }
  };

  const openDetail = async (site: Site) => {
    setDetailSite(site);
    setDetailData(null);
    setDetailLoading(true);
    try {
      setDetailData(await api.getSiteDetail(site.id));
    } catch {
      // on garde au moins les infos de base
    } finally {
      setDetailLoading(false);
    }
  };

  // Couleur + libellé selon l'urgence d'une expiration (SSL / domaine).
  const expiryStatus = (days: number | null) => {
    if (days === null) return { color: colors.textFaint, label: 'En attente' };
    if (days <= 0) return { color: colors.offline, label: 'Expiré' };
    if (days <= 7) return { color: colors.offline, label: `${days} j restants` };
    if (days <= 30) return { color: '#F59E0B', label: `${days} j restants` };
    return { color: colors.online, label: `${days} j restants` };
  };

  // Ouverture du détail depuis un tap sur notification (param `openSiteId`).
  // On attend que la liste soit chargée, puis on ouvre le site et on efface le param.
  const openSiteId = (route.params as { openSiteId?: number } | undefined)?.openSiteId;
  useEffect(() => {
    if (openSiteId == null || sites.length === 0) return;
    const target = sites.find((s) => s.id === openSiteId);
    if (target) openDetail(target);
    navigation.setParams({ openSiteId: undefined } as never);
  }, [openSiteId, sites, navigation]);

  const openSettings = (site: Site) => {
    setDetailSite(null);
    // Attendre la fin de l'animation de sortie de la feuille détail (~200 ms) :
    // iOS ne peut pas présenter une seconde modale pendant qu'une autre se ferme.
    setTimeout(() => {
      setEditSite(site);
      setEditName(site.name || '');
      setEditUrl(site.url);
      setEditInterval(site.check_interval || 30);
      setEditMaintenance(!!site.maintenance_mode);
    }, 260);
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
      showToast('Réglages enregistrés', 'success');
    } catch (e: any) {
      showToast(e?.message || 'Enregistrement impossible.', 'error');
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
              // Retirer le site des épinglés (le widget se resynchronise via l'effet).
              unpin(site.id).then(setPinnedIds).catch(() => {});
              showToast('Site supprimé', 'success');
            } catch (e: any) {
              showToast(e?.message || 'Suppression impossible.', 'error');
            }
          },
        },
      ]
    );
  };

  const renderSite = ({ item, index }: { item: Site; index: number }) => {
    const color =
      item.status === 'online'
        ? colors.online
        : item.status === 'offline'
        ? colors.offline
        : colors.unknown;
    const label =
      item.status === 'online'
        ? 'En ligne'
        : item.status === 'offline'
        ? 'Hors ligne'
        : 'En attente';

    return (
      <FadeInView delay={Math.min(index, 8) * 45}>
      <PressableScale
        style={[styles.card, { borderLeftColor: color }]}
        onPress={() => openDetail(item)}
      >
        <View style={styles.cardHeader}>
          <View style={styles.dotWrap}>
            <PulseDot color={color} size={9} />
          </View>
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
          <TouchableOpacity
            onPress={() => handleTogglePin(item)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={
              pinnedIds.includes(item.id) ? 'Retirer ce site du widget' : 'Épingler ce site dans le widget'
            }
          >
            <Text style={[styles.pinStar, pinnedIds.includes(item.id) && styles.pinStarOn]}>
              {pinnedIds.includes(item.id) ? '★' : '☆'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.metrics}>
          <Metric styles={styles} colors={colors} label="Dernière vérif." value={item.last_checked_at || '—'} />
          <Metric
            styles={styles}
            colors={colors}
            label="Disponibilité"
            value={item.uptime_pct !== null ? `${item.uptime_pct}%` : '—'}
            highlight={item.uptime_pct === 100}
          />
          <Metric
            styles={styles}
            colors={colors}
            label="Temps réponse"
            value={item.avg_response_ms !== null ? `${item.avg_response_ms} ms` : '—'}
          />
        </View>
        {item.maintenance_mode && (
          <View style={styles.maintenanceTagRow}>
            <Ionicons name="construct-outline" size={13} color="#F59E0B" />
            <Text style={styles.maintenanceTag}>Mode maintenance actif</Text>
          </View>
        )}
      </PressableScale>
      </FadeInView>
    );
  };

  // Carte en mode réorganisation (drag & drop) : visuel seul, sans flèches.
  // Le tap (détail) et l'appui long (drag) sont gérés par DraggableList.
  const renderDragCard = (item: Site, isActive: boolean) => {
    const color =
      item.status === 'online'
        ? colors.online
        : item.status === 'offline'
        ? colors.offline
        : colors.unknown;
    const label =
      item.status === 'online'
        ? 'En ligne'
        : item.status === 'offline'
        ? 'Hors ligne'
        : 'En attente';
    return (
      <View
        style={[
          styles.card,
          { borderLeftColor: color, marginBottom: 0 },
          isActive && styles.cardDragging,
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.dotWrap}>
            <PulseDot color={color} size={9} />
          </View>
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
          <TouchableOpacity
            onPress={() => handleTogglePin(item)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={
              pinnedIds.includes(item.id) ? 'Retirer ce site du widget' : 'Épingler ce site dans le widget'
            }
          >
            <Text style={[styles.pinStar, pinnedIds.includes(item.id) && styles.pinStarOn]}>
              {pinnedIds.includes(item.id) ? '★' : '☆'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.metrics}>
          <Metric styles={styles} colors={colors} label="Dernière vérif." value={item.last_checked_at || '—'} />
          <Metric
            styles={styles}
            colors={colors}
            label="Disponibilité"
            value={item.uptime_pct !== null ? `${item.uptime_pct}%` : '—'}
            highlight={item.uptime_pct === 100}
          />
          <Metric
            styles={styles}
            colors={colors}
            label="Temps réponse"
            value={item.avg_response_ms !== null ? `${item.avg_response_ms} ms` : '—'}
          />
        </View>
        {item.maintenance_mode && (
          <View style={styles.maintenanceTagRow}>
            <Ionicons name="construct-outline" size={13} color="#F59E0B" />
            <Text style={styles.maintenanceTag}>Mode maintenance actif</Text>
          </View>
        )}
      </View>
    );
  };

  const displayed = sites.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (s.name || '').toLowerCase().includes(q) || s.url.toLowerCase().includes(q);
  });

  // Glisser-déposer toujours disponible, sauf pendant une recherche
  // (réordonner un sous-ensemble filtré n'aurait pas de sens).
  const canReorder = query.trim() === '';

  return (
    <PageTransition style={{ flex: 1 }}>
      <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Mes sites</Text>
        <Text style={styles.subtitle}>{sites.length} site(s) surveillé(s)</Text>
      </View>

      {sites.length > 0 && (
        <View style={styles.filterBar}>
          <TextInput
            style={styles.search}
            placeholder="Rechercher un site…"
            placeholderTextColor={colors.textMuted}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : error && sites.length === 0 ? (
        <ErrorState onRetry={loadSites} />
      ) : canReorder ? (
        <ScrollView contentContainerStyle={styles.list} scrollEnabled={!dragging}>
          {displayed.length > 1 && (
            <Text style={styles.reorderHint}>Maintenez une carte pour la déplacer</Text>
          )}
          <DraggableList
            data={displayed}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderDragCard}
            onItemPress={openDetail}
            onReorder={handleReorder}
            onDragStateChange={setDragging}
          />
        </ScrollView>
      ) : (
        <FlatList
          data={displayed}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderSite}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{query ? 'Aucun résultat' : 'Aucun site'}</Text>
              <Text style={styles.emptyText}>
                {query
                  ? "Aucun site ne correspond à votre recherche."
                  : "Ajoutez un site depuis l'onglet « Sites » pour démarrer la surveillance."}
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

      {/* ── Modale détail (graphique + historique) ────────────────────── */}
      <BottomSheet visible={detailSite !== null} onClose={() => setDetailSite(null)}>
        <View style={[styles.modalCard, { maxHeight: SHEET_MAX_HEIGHT }]}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>{detailSite?.name || detailSite?.url}</Text>
              <Text style={[styles.siteUrl, { marginBottom: 16 }]}>{detailSite?.url}</Text>

              {detailLoading && !detailData ? (
                <ActivityIndicator color={colors.primary} style={{ marginVertical: 30 }} />
              ) : detailData ? (
                <>
                  <View style={styles.detailStats}>
                    <DetailStat
                      styles={styles}
                      label="Dispo. 24h"
                      value={detailData.uptime_24h !== null ? `${detailData.uptime_24h}%` : '—'}
                    />
                    <DetailStat
                      styles={styles}
                      label="Dispo. 7j"
                      value={detailData.uptime_7d !== null ? `${detailData.uptime_7d}%` : '—'}
                    />
                    <DetailStat
                      styles={styles}
                      label="Réponse moy."
                      value={detailData.avg_response_ms ? `${detailData.avg_response_ms} ms` : '—'}
                    />
                  </View>

                  {detailData.history.length > 0 && (
                    <View style={styles.chartBlock}>
                      <Text style={styles.chartTitle}>Temps de réponse · 40 derniers contrôles</Text>
                      <ResponseChart history={detailData.history} colors={colors} />
                    </View>
                  )}

                  {/* SSL & domaine — envoyés par le serveur uniquement si l'offre
                      de l'utilisateur inclut ces fonctionnalités (Pro / Business). */}
                  {(detailData.ssl || detailData.domain) && (
                    <View style={styles.certBlock}>
                      {detailData.ssl && (
                        <View style={styles.certRow}>
                          <Ionicons
                            name="lock-closed-outline"
                            size={18}
                            color={expiryStatus(detailData.ssl.days_left).color}
                          />
                          <View style={{ flex: 1, marginLeft: 10 }}>
                            <Text style={styles.certTitle}>Certificat SSL</Text>
                            <Text style={styles.certDesc} numberOfLines={2}>
                              {detailData.ssl.days_left === null
                                ? 'En attente de la première vérification.'
                                : `Expire le ${detailData.ssl.expires_at}` +
                                  (detailData.ssl.issuer ? ` · ${detailData.ssl.issuer}` : '')}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.certBadge,
                              { color: expiryStatus(detailData.ssl.days_left).color },
                            ]}
                          >
                            {expiryStatus(detailData.ssl.days_left).label}
                          </Text>
                        </View>
                      )}

                      {detailData.domain && (
                        <View style={styles.certRow}>
                          <Ionicons
                            name="globe-outline"
                            size={18}
                            color={expiryStatus(detailData.domain.days_left).color}
                          />
                          <View style={{ flex: 1, marginLeft: 10 }}>
                            <Text style={styles.certTitle}>Nom de domaine</Text>
                            <Text style={styles.certDesc} numberOfLines={2}>
                              {detailData.domain.days_left === null
                                ? 'En attente de la première vérification.'
                                : `Expire le ${detailData.domain.expires_at}`}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.certBadge,
                              { color: expiryStatus(detailData.domain.days_left).color },
                            ]}
                          >
                            {expiryStatus(detailData.domain.days_left).label}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}

                  <Text style={styles.chartTitle}>Derniers contrôles</Text>
                  {detailData.history
                    .slice()
                    .reverse()
                    .slice(0, 10)
                    .map((c, i) => {
                      const cc =
                        c.status === 'online'
                          ? colors.online
                          : c.status === 'offline'
                          ? colors.offline
                          : colors.unknown;
                      return (
                        <View key={i} style={styles.checkRow}>
                          <View style={[styles.checkDot, { backgroundColor: cc }]} />
                          <Text style={[styles.checkStatus, { color: cc }]} numberOfLines={1}>
                            {c.status === 'online'
                              ? 'En ligne'
                              : c.status === 'offline'
                              ? 'Hors ligne'
                              : 'En attente'}
                            {c.response_time_ms ? ` · ${c.response_time_ms} ms` : ''}
                            {c.http_code ? ` · ${c.http_code}` : ''}
                          </Text>
                          <Text style={styles.checkTime}>{c.time_ago}</Text>
                        </View>
                      );
                    })}
                </>
              ) : (
                <Text style={[styles.siteUrl, { marginVertical: 20 }]}>Données indisponibles.</Text>
              )}

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalCancel]}
                  onPress={() => setDetailSite(null)}
                >
                  <Text style={styles.modalCancelText}>Fermer</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalConfirm]}
                  onPress={() => detailSite && openSettings(detailSite)}
                >
                  <Text style={styles.modalConfirmText}>Réglages</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
        </View>
      </BottomSheet>

      {/* ── Modale ajout ──────────────────────────────────────────────── */}
      <BottomSheet visible={addVisible} onClose={() => setAddVisible(false)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Ajouter un site</Text>

            <Text style={styles.label}>Adresse du site</Text>
            <TextInput
              style={styles.input}
              placeholder="https://monsite.fr"
              placeholderTextColor={colors.textMuted}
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
              placeholderTextColor={colors.textMuted}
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
      </BottomSheet>

      {/* ── Modale réglages ───────────────────────────────────────────── */}
      <BottomSheet visible={editSite !== null} onClose={() => setEditSite(null)}>
          <View style={[styles.modalCard, { maxHeight: SHEET_MAX_HEIGHT }]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>Réglages du site</Text>

              <Text style={styles.label}>Nom du site (facultatif)</Text>
              <TextInput
                style={styles.input}
                placeholder="Mon site"
                placeholderTextColor={colors.textMuted}
                value={editName}
                onChangeText={setEditName}
                editable={!saving}
              />

              <Text style={styles.label}>Adresse du site</Text>
              <TextInput
                style={styles.input}
                placeholder="https://monsite.fr"
                placeholderTextColor={colors.textMuted}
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
                  trackColor={{ false: colors.border, true: colors.primary }}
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
      </BottomSheet>
      </SafeAreaView>
    </PageTransition>
  );
}

function DetailStat({
  styles,
  label,
  value,
}: {
  styles: ReturnType<typeof makeStyles>;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detailStat}>
      <Text style={styles.detailStatVal}>{value}</Text>
      <Text style={styles.detailStatLabel}>{label}</Text>
    </View>
  );
}

function Metric({
  label,
  value,
  highlight,
  styles,
  colors,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  styles: ReturnType<typeof makeStyles>;
  colors: ThemeColors;
}) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, highlight && { color: colors.online }]}>{value}</Text>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.card,
  },
  title: { fontSize: 24, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 13, color: colors.textFaint, marginTop: 2 },
  filterBar: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12 },
  search: {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 15,
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 16, flexGrow: 1 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderLeftWidth: 4,
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  dotWrap: { marginTop: 5, marginRight: 10 },
  siteName: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 3 },
  siteUrl: { fontSize: 13, color: colors.textFaint },
  badge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  pinStar: { color: colors.textFaint, fontSize: 18, marginLeft: 10 },
  pinStarOn: { color: '#FBBF24' },
  reorderHint: {
    fontSize: 12,
    color: colors.textFaint,
    textAlign: 'center',
    marginBottom: 10,
    fontStyle: 'italic',
  },
  cardDragging: {
    borderColor: colors.primary,
    borderWidth: 1,
    backgroundColor: colors.card,
  },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  metrics: { flexDirection: 'row', justifyContent: 'space-between' },
  metric: { flex: 1 },
  metricLabel: {
    fontSize: 10,
    color: colors.textFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  metricValue: { fontSize: 15, fontWeight: '700', color: colors.textSoft },
  certBlock: { marginBottom: 18, gap: 8 },
  certRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  certTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  certDesc: { fontSize: 12, color: colors.textFaint, marginTop: 2 },
  certBadge: { fontSize: 13, fontWeight: '700', marginLeft: 10 },
  maintenanceTagRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 },
  maintenanceTag: { fontSize: 12, color: '#F59E0B', fontWeight: '600' },
  detailStats: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  detailStat: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  detailStatVal: { fontSize: 17, fontWeight: '800', color: colors.text },
  detailStatLabel: {
    fontSize: 10,
    color: colors.textFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginTop: 3,
  },
  chartBlock: { marginBottom: 18 },
  chartTitle: {
    fontSize: 12,
    color: colors.textFaint,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  checkDot: { width: 8, height: 8, borderRadius: 4 },
  checkStatus: { flex: 1, fontSize: 13, fontWeight: '600' },
  checkTime: { fontSize: 12, color: colors.textFaint },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 80 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: colors.text, marginBottom: 8 },
  emptyText: { fontSize: 14, color: colors.textFaint, textAlign: 'center', paddingHorizontal: 32 },
  bottomBar: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: colors.card,
  },
  primaryBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: colors.primary,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  modalCard: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    paddingBottom: 36,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  modalTitle: { fontSize: 20, fontWeight: '800', color: colors.text, marginBottom: 20 },
  label: { fontSize: 13, color: colors.textSoft, fontWeight: '600', marginBottom: 6 },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    color: colors.text,
    marginBottom: 16,
    fontSize: 16,
  },
  intervalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  intervalChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  intervalChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  intervalChipLocked: { opacity: 0.45 },
  intervalChipText: { color: colors.textSoft, fontWeight: '600', fontSize: 14 },
  intervalChipTextActive: { color: '#FFFFFF' },
  hintUpgrade: { fontSize: 12, color: colors.textFaint, marginBottom: 16, lineHeight: 17 },
  maintenanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 14,
    marginTop: 8,
    marginBottom: 8,
  },
  maintenanceTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  maintenanceDesc: { fontSize: 12, color: colors.textFaint, marginTop: 2, lineHeight: 17 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  modalBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  modalCancel: { backgroundColor: colors.card },
  modalCancelText: { color: colors.textSoft, fontWeight: '600', fontSize: 15 },
  modalConfirm: { backgroundColor: colors.primary },
  modalConfirmText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  deleteBtn: {
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.danger,
  },
  deleteBtnText: { color: colors.danger, fontWeight: '700', fontSize: 15 },
});
