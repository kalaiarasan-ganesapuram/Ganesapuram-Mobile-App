import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl, KeyboardAvoidingView, Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import ScreenHeader from '../components/ScreenHeader';
import { ACCENT, SPACING, RADIUS, TYPE } from '../theme';
import {
  fetchActiveTrips, fetchAdminTrips, fetchBlueMoonTrip, logError,
  type BlueMoonTrip, type RosterEntry, type Collection,
} from '../api';
import TripTab from './bluemoon/TripTab';
import NewBookingTab from './bluemoon/NewBookingTab';
import MyBookingsTab from './bluemoon/MyBookingsTab';
import AdminTab from './bluemoon/AdminTab';
import { Sheet } from './bluemoon/sheets';
import { formatDate } from './bluemoon/shared';

interface TripSummary { id: string; name: string; date?: string | null; destination?: string | null; isActive?: boolean }
type Tab = 'trip' | 'book' | 'mine' | 'admin';

// One line under the tab bar saying what this tab is for.
const HELP: Record<Tab, string> = {
  trip: 'பயண விவரம், கட்டணம் மற்றும் இருக்கைகள்',
  book: 'இருக்கை பதிவு செய்ய கீழே உள்ள படிகளை நிரப்பவும்',
  mine: 'நீங்கள் பதிவு செய்த டிக்கெட்டுகளின் நிலை மற்றும் கட்டணம்',
  admin: 'பதிவுகளை ஏற்கவும், கட்டணம் பதிவு செய்யவும், பயணங்களை அமைக்கவும்',
};

// Blue Moon Holiday and Tourism.
//   பயணம்          — what the trip is and what it costs
//   புதிய டிக்கெட்   — book a seat, step by step
//   என் டிக்கெட்    — every ticket the member's household booked, with its status
//   நிர்வாகம்       — admin desk and trip setup (IsBlueMoonAdmin__c only)
export default function TripsScreen({ navigation }: any) {
  const { theme } = useTheme();
  const { member, isLoggedIn, refreshMember } = useAuth();
  // The server reports admin rights with every trip it returns; a session
  // restored from before the flag existed would otherwise hide the admin tab.
  const [serverAdmin, setServerAdmin] = useState(false);
  const isAdmin = isLoggedIn && (member?.isBlueMoonAdmin === true || serverAdmin);

  // Pick up admin rights (or their removal) granted since this session began.
  useEffect(() => { if (isLoggedIn) refreshMember().catch(() => {}); }, [isLoggedIn]);

  const [tab, setTab] = useState<Tab>('trip');
  const [activeTrips, setActiveTrips] = useState<TripSummary[]>([]);
  const [allTrips, setAllTrips] = useState<TripSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [trip, setTrip] = useState<BlueMoonTrip | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [collection, setCollection] = useState<Collection | null>(null);
  const [viewerAge, setViewerAge] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState('');

  // Customers only ever see trips an admin has opened; the admin tab also
  // lists closed trips so their bookings and payments stay manageable.
  const choices = tab === 'admin' ? allTrips : activeTrips;

  const loadTrips = useCallback(async () => {
    setError('');
    try {
      const [active, admin] = await Promise.all([
        fetchActiveTrips(),
        isAdmin ? fetchAdminTrips().catch(() => null) : Promise.resolve(null),
      ]);
      setActiveTrips(active.trips);
      if (admin?.success) {
        setAllTrips(admin.trips.map(t => ({ id: t.id, name: t.name, date: t.date, destination: t.destination, isActive: t.isActive })));
      }
    } catch (e: any) {
      logError('Trips Load Failed', e?.message || 'Failed to load trips');
      setError('சேவையகத்துடன் இணைப்பு தோல்வி');
    } finally { setLoading(false); }
  }, [isAdmin]);

  useEffect(() => { loadTrips(); }, [loadTrips]);

  // Keep the selection valid for whichever list the current tab shows.
  useEffect(() => {
    if (tab === 'mine') return;
    if (!choices.length) { setSelectedId(null); setTrip(null); setRoster([]); setCollection(null); return; }
    if (!selectedId || !choices.some(p => p.id === selectedId)) setSelectedId(choices[0].id);
  }, [tab, choices, selectedId]);

  const loadDetail = useCallback(async (id: string, quiet = false) => {
    if (!quiet) setDetailLoading(true);
    try {
      const data = await fetchBlueMoonTrip(id);
      if (data.success) {
        setTrip(data.trip);
        setRoster(data.roster);
        setCollection(data.collection);
        setViewerAge(data.viewer?.age ?? null);
        setServerAdmin(data.viewer?.isAdmin === true);
      }
    } catch (e: any) {
      logError('Trip Detail Failed', e?.message || `Failed for ${id}`);
    } finally { setDetailLoading(false); }
  }, []);

  useEffect(() => { if (selectedId) loadDetail(selectedId); }, [selectedId, loadDetail]);

  const reload = useCallback(() => {
    loadTrips();
    if (selectedId) loadDetail(selectedId, true);
    setRefreshKey(k => k + 1);
  }, [loadTrips, selectedId, loadDetail]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadTrips();
    if (selectedId) await loadDetail(selectedId, true);
    setRefreshKey(k => k + 1);
    setRefreshing(false);
  }, [loadTrips, loadDetail, selectedId]);

  const tabs: { key: Tab; label: string; icon: any }[] = [
    { key: 'trip', label: 'பயணம்', icon: 'map-outline' },
    { key: 'book', label: 'புதிய டிக்கெட்', icon: 'add-circle-outline' },
    ...(isLoggedIn ? [{ key: 'mine' as Tab, label: 'என் டிக்கெட்', icon: 'ticket-outline' }] : []),
    ...(isAdmin ? [{ key: 'admin' as Tab, label: 'நிர்வாகம்', icon: 'shield-checkmark-outline' }] : []),
  ];

  const s = styles(theme);
  const selected = choices.find(c => c.id === selectedId);
  const showSelector = tab !== 'mine' && choices.length > 1;
  const myTickets = roster.filter(r => r.isMine).length;

  const body = () => {
    if (tab === 'mine') return <MyBookingsTab theme={theme} refreshKey={refreshKey} onBook={() => setTab('book')} />;
    if (tab === 'admin' && isAdmin) {
      return (
        <AdminTab
          trip={detailLoading ? null : trip}
          roster={roster}
          collection={collection}
          theme={theme}
          onChanged={reload}
        />
      );
    }
    if (detailLoading) return <ActivityIndicator color={ACCENT.primary} style={{ marginTop: SPACING.xl }} />;
    if (!trip) {
      return (
        <View style={s.center}>
          <Ionicons name="bus-outline" size={40} color={theme.textMuted} />
          <Text style={s.emptyTitle}>தற்போது திறந்த பயணங்கள் இல்லை</Text>
          <Text style={s.infoText}>புதிய பயணம் அறிவிக்கப்பட்டதும் இங்கே காட்டப்படும்.</Text>
        </View>
      );
    }
    if (tab === 'book') {
      return (
        <NewBookingTab
          trip={trip}
          roster={roster}
          viewerAge={viewerAge}
          theme={theme}
          onBooked={reload}
          onViewTickets={isLoggedIn ? () => setTab('mine') : undefined}
        />
      );
    }
    return (
      <TripTab
        trip={trip}
        roster={roster}
        theme={theme}
        myTickets={isLoggedIn ? myTickets : 0}
        onBook={() => setTab('book')}
        onViewTickets={() => setTab('mine')}
      />
    );
  };

  return (
    <View style={s.root}>
      <StatusBar style={theme.statusBar} />
      <ScreenHeader title="Blue Moon" onBack={() => navigation.goBack()} />

      <View style={s.tabBar}>
        {tabs.map(t => {
          const on = t.key === tab;
          return (
            <TouchableOpacity key={t.key} onPress={() => setTab(t.key)} activeOpacity={0.7} style={[s.tab, on && s.tabOn]}>
              <Ionicons name={t.icon} size={19} color={on ? '#FFFFFF' : theme.textMuted} />
              <Text style={[s.tabText, on && s.tabTextOn]} numberOfLines={1}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Text style={s.help}>{HELP[tab]}</Text>

      {loading ? (
        <View style={s.center}><ActivityIndicator color={ACCENT.primary} /></View>
      ) : error ? (
        <View style={s.center}>
          <Ionicons name="cloud-offline-outline" size={34} color={theme.textMuted} />
          <Text style={s.infoText}>{error}</Text>
          <TouchableOpacity onPress={() => { setLoading(true); loadTrips(); }} activeOpacity={0.6}>
            <Text style={s.retry}>மீண்டும் முயற்சி</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            contentContainerStyle={s.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ACCENT.primary} />}
          >
            {showSelector && selected && (
              <TouchableOpacity onPress={() => setPicking(true)} activeOpacity={0.7} style={s.selector}>
                <Ionicons name="bus-outline" size={18} color={ACCENT.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={s.selectorLabel}>பயணம்</Text>
                  <Text style={s.selectorValue} numberOfLines={1}>{selected.name}</Text>
                </View>
                <Text style={s.change}>மாற்று</Text>
                <Ionicons name="chevron-down" size={16} color={ACCENT.primary} />
              </TouchableOpacity>
            )}
            {body()}
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      <Sheet visible={picking} onClose={() => setPicking(false)} theme={theme}>
        <Text style={s.sheetTitle}>பயணத்தைத் தேர்ந்தெடுக்கவும்</Text>
        {choices.map(c => {
          const on = c.id === selectedId;
          return (
            <TouchableOpacity
              key={c.id}
              onPress={() => { setSelectedId(c.id); setPicking(false); }}
              activeOpacity={0.7}
              style={[s.option, on && s.optionOn]}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.optionName}>{c.name}</Text>
                <Text style={s.optionSub}>
                  {[c.destination, formatDate(c.date ?? null), tab === 'admin' ? (c.isActive ? 'திறந்தது' : 'மூடியது') : null]
                    .filter(Boolean).join(' · ')}
                </Text>
              </View>
              {on && <Ionicons name="checkmark-circle" size={20} color={ACCENT.primary} />}
            </TouchableOpacity>
          );
        })}
      </Sheet>
    </View>
  );
}

const styles = (theme: any) => StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.background },
  content: { padding: SPACING.md, paddingTop: SPACING.sm, paddingBottom: SPACING.xxl, gap: SPACING.md },
  tabBar: {
    flexDirection: 'row', gap: 4, marginHorizontal: SPACING.md, padding: 4,
    borderRadius: RADIUS.md, backgroundColor: theme.surface,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 8, borderRadius: RADIUS.sm },
  tabOn: { backgroundColor: ACCENT.primary },
  tabText: { ...TYPE.micro, fontSize: 10.5, color: theme.textMuted },
  tabTextOn: { color: '#FFFFFF' },
  help: { ...TYPE.caption, color: theme.textMuted, marginHorizontal: SPACING.md + 4, marginTop: 8 },
  selector: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: theme.card, borderRadius: RADIUS.md, padding: SPACING.sm,
    borderWidth: 1, borderColor: ACCENT.border,
  },
  selectorLabel: { ...TYPE.caption, fontSize: 10, color: theme.textMuted },
  selectorValue: { ...TYPE.bodyStrong, color: theme.text },
  change: { ...TYPE.label, color: ACCENT.primary },
  sheetTitle: { ...TYPE.heading, color: theme.text, marginBottom: SPACING.sm },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: SPACING.sm,
    borderRadius: RADIUS.md, backgroundColor: theme.surface, marginBottom: 8,
  },
  optionOn: { borderWidth: 1.5, borderColor: ACCENT.primary },
  optionName: { ...TYPE.bodyStrong, color: theme.text },
  optionSub: { ...TYPE.caption, color: theme.textMuted, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.xl, gap: 10 },
  emptyTitle: { ...TYPE.heading, color: theme.text, textAlign: 'center' },
  infoText: { ...TYPE.label, color: theme.textSecondary, textAlign: 'center' },
  retry: { ...TYPE.bodyStrong, color: ACCENT.primary, marginTop: 4 },
});
