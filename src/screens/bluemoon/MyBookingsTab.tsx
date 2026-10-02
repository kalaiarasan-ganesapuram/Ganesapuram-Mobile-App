import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ACCENT, SPACING, RADIUS, TYPE } from '../../theme';
import { fetchMyBookings, logError, type Booking } from '../../api';
import { money, formatDate } from './shared';
import { BookingSheet, type EditableBooking } from './sheets';

const GREEN = '#34D399';
const AMBER = '#F59E0B';
const RED = '#F87171';

// Where a ticket is in its journey, in words a traveller understands.
function stageOf(b: Booking) {
  const inv = b.billing;
  if (b.status === 'Rejected') return { step: -1, tint: RED, icon: 'close-circle', text: 'இந்த பதிவு ஏற்கப்படவில்லை' };
  if (b.status === 'Cancelled') return { step: -1, tint: RED, icon: 'ban', text: 'இந்த பதிவு ரத்து செய்யப்பட்டது' };
  if (b.status !== 'Accepted') {
    return { step: 1, tint: AMBER, icon: 'time', text: 'Blue Moon குழுவின் ஏற்புக்காக காத்திருக்கிறது' };
  }
  if (!inv || inv.status !== 'Issued') {
    return { step: 2, tint: ACCENT.primary, icon: 'checkmark-circle', text: 'இருக்கை உறுதி! விலைப்பட்டியல் விரைவில் மின்னஞ்சலில் வரும்' };
  }
  if (inv.balance > 0) {
    return { step: 3, tint: AMBER, icon: 'wallet', text: `மீதம் ${money(inv.balance)} செலுத்த வேண்டும்` };
  }
  return { step: 4, tint: GREEN, icon: 'checkmark-done-circle', text: 'முழுமையாக செலுத்தப்பட்டது — பயணத்திற்கு தயார்!' };
}

const STEPS = ['பதிவு', 'ஏற்பு', 'விலைப்பட்டியல்', 'செலுத்தம்'];

// Every ticket in the member's household across all trips: their own, the ones
// they booked for others, and any made with an email or phone they share.
export default function MyBookingsTab({ theme, refreshKey, onBook }: {
  theme: any; refreshKey: number; onBook: () => void;
}) {
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<EditableBooking | null>(null);
  const [openPayments, setOpenPayments] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await fetchMyBookings();
      setBookings(data.bookings ?? []);
    } catch (e: any) {
      if (e?.response?.status === 401) setError('மீண்டும் உள்நுழையவும் (OTP) — அதன் பிறகு உங்கள் டிக்கெட்டுகள் தெரியும்');
      else {
        setError('டிக்கெட்டுகளை ஏற்ற முடியவில்லை');
        logError('My Bookings Failed', e?.message || 'unknown');
      }
    }
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  const s = styles(theme);

  if (error) {
    return (
      <View style={s.center}>
        <Ionicons name="lock-closed-outline" size={34} color={theme.textMuted} />
        <Text style={s.info}>{error}</Text>
      </View>
    );
  }
  if (!bookings) return <ActivityIndicator color={ACCENT.primary} style={{ marginTop: SPACING.xl }} />;

  const newButton = (
    <TouchableOpacity onPress={onBook} activeOpacity={0.85} style={s.newBtn}>
      <Ionicons name="add-circle-outline" size={20} color="#FFFFFF" />
      <Text style={s.newText}>புதிய டிக்கெட் பதிவு</Text>
    </TouchableOpacity>
  );

  if (!bookings.length) {
    return (
      <>
        <View style={s.center}>
          <Ionicons name="ticket-outline" size={44} color={theme.textMuted} />
          <Text style={s.emptyTitle}>இன்னும் டிக்கெட்டுகள் இல்லை</Text>
          <Text style={s.info}>ஒரு பயணத்திற்கு பதிவு செய்தால் அது இங்கே காட்டப்படும்.</Text>
        </View>
        {newButton}
      </>
    );
  }

  const live = bookings.filter(b => b.status !== 'Rejected' && b.status !== 'Cancelled');
  const due = live.reduce((sum, b) => sum + (b.billing?.balance ?? 0), 0);

  return (
    <>
      {newButton}

      {due > 0 && (
        <View style={s.dueBanner}>
          <Ionicons name="wallet-outline" size={20} color={AMBER} />
          <Text style={s.dueText}>மொத்தம் செலுத்த வேண்டியது</Text>
          <Text style={s.dueAmount}>{money(due)}</Text>
        </View>
      )}

      {bookings.map(b => {
        const stage = stageOf(b);
        const inv = b.billing;
        const receipts = inv?.receipts ?? [];
        const showPayments = openPayments === b.id;
        return (
          <View key={b.id} style={s.ticket}>
            {/* Trip + traveller */}
            <View style={s.ticketHead}>
              <View style={s.ticketIcon}>
                <Ionicons name="bus" size={18} color={ACCENT.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.trip} numberOfLines={1}>{b.tripName}</Text>
                <Text style={s.meta}>{[formatDate(b.tripDate), b.destination].filter(Boolean).join(' · ')}</Text>
              </View>
            </View>
            <View style={s.traveller}>
              <Text style={s.travellerLabel}>பயணி</Text>
              <Text style={s.travellerName}>{b.name}{b.isSelf ? ' (நான்)' : ''}</Text>
              {!b.isSelf && b.registeredBy ? (
                <Text style={s.meta}>பதிவு செய்தவர்: {b.bookedByMe ? 'நான்' : b.registeredBy}</Text>
              ) : null}
            </View>

            {/* Status in words */}
            <View style={[s.status, { backgroundColor: stage.tint + '1F' }]}>
              <Ionicons name={stage.icon as any} size={20} color={stage.tint} />
              <Text style={[s.statusText, { color: theme.text }]}>{stage.text}</Text>
            </View>

            {/* Progress */}
            {stage.step > 0 && (
              <View style={s.stepper}>
                {STEPS.map((label, i) => {
                  const done = i < stage.step;
                  return (
                    <View key={label} style={s.stepCol}>
                      <View style={s.stepRow}>
                        <View style={[s.stepLine, { opacity: i === 0 ? 0 : 1, backgroundColor: done ? GREEN : theme.border }]} />
                        <View style={[s.stepDot, { backgroundColor: done ? GREEN : theme.surface, borderColor: done ? GREEN : theme.border }]}>
                          {done && <Ionicons name="checkmark" size={11} color="#FFFFFF" />}
                        </View>
                        <View style={[s.stepLine, { opacity: i === STEPS.length - 1 ? 0 : 1, backgroundColor: i < stage.step - 1 ? GREEN : theme.border }]} />
                      </View>
                      <Text style={[s.stepLabel, done && { color: theme.text }]} numberOfLines={1}>{label}</Text>
                    </View>
                  );
                })}
              </View>
            )}

            {/* Money */}
            {inv && (
              <View style={s.moneyRow}>
                <MoneyCell label="மொத்தம்" value={money(inv.total)} theme={theme} />
                <MoneyCell label={inv.status === 'Draft' ? 'முன்பணம்' : 'செலுத்தியது'} value={money(inv.paid)} theme={theme} tint={GREEN} />
                <MoneyCell label="மீதம்" value={money(inv.balance)} theme={theme} tint={inv.balance > 0 ? RED : theme.text} />
              </View>
            )}

            {/* Actions */}
            <View style={s.actions}>
              {b.ticketUrl && <Action icon="ticket-outline" label="டிக்கெட்" onPress={() => Linking.openURL(b.ticketUrl!)} />}
              {inv?.invoiceUrl && <Action icon="document-text-outline" label="விலைப்பட்டியல்" onPress={() => Linking.openURL(inv.invoiceUrl!)} />}
              {receipts.length > 0 && (
                <Action
                  icon="receipt-outline"
                  label={`ரசீதுகள் (${receipts.length})`}
                  onPress={() => setOpenPayments(showPayments ? null : b.id)}
                />
              )}
              {b.status === 'Pending Acceptance' && (
                <Action icon="create-outline" label="திருத்து" onPress={() => setEditing({ ...b })} />
              )}
            </View>

            {showPayments && (
              <View style={s.receipts}>
                {receipts.map(r => (
                  <TouchableOpacity key={r.id} onPress={() => Linking.openURL(r.url)} activeOpacity={0.7} style={s.receipt}>
                    <Ionicons name="receipt-outline" size={16} color={theme.textMuted} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.receiptAmount}>{money(r.amount)} · {r.mode ?? '-'}</Text>
                      <Text style={s.meta}>{r.number} · {formatDate(r.date)}</Text>
                    </View>
                    <Ionicons name="download-outline" size={18} color={ACCENT.primary} />
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        );
      })}

      <BookingSheet
        booking={editing}
        theme={theme}
        onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); load(); }}
      />
    </>
  );

  function MoneyCell({ label, value, theme: t, tint }: { label: string; value: string; theme: any; tint?: string }) {
    return (
      <View style={{ flex: 1, alignItems: 'center' }}>
        <Text style={{ ...TYPE.bodyStrong, color: tint ?? t.text }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        <Text style={{ ...TYPE.caption, fontSize: 10, color: t.textMuted }}>{label}</Text>
      </View>
    );
  }

  function Action({ icon, label, onPress }: { icon: any; label: string; onPress: () => void }) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={s.action}>
        <Ionicons name={icon} size={15} color={ACCENT.primary} />
        <Text style={s.actionText}>{label}</Text>
      </TouchableOpacity>
    );
  }
}

const styles = (theme: any) => StyleSheet.create({
  newBtn: {
    flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: ACCENT.primary, borderRadius: RADIUS.md, paddingVertical: 14,
  },
  newText: { ...TYPE.bodyStrong, color: '#FFFFFF' },
  dueBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(245,158,11,0.12)', borderRadius: RADIUS.md, padding: SPACING.sm,
  },
  dueText: { ...TYPE.label, color: theme.text, flex: 1 },
  dueAmount: { ...TYPE.heading, color: AMBER },
  ticket: {
    backgroundColor: theme.card, borderRadius: RADIUS.lg, padding: SPACING.md,
    borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border,
  },
  ticketHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ticketIcon: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: ACCENT.tintStrong,
    alignItems: 'center', justifyContent: 'center',
  },
  trip: { ...TYPE.heading, color: theme.text },
  meta: { ...TYPE.caption, color: theme.textMuted, marginTop: 1 },
  traveller: {
    marginTop: SPACING.sm, paddingTop: SPACING.sm,
    borderTopWidth: 1, borderTopColor: theme.divider, borderStyle: 'dashed',
  },
  travellerLabel: { ...TYPE.caption, fontSize: 10, color: theme.textMuted },
  travellerName: { ...TYPE.bodyStrong, color: theme.text, marginTop: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: RADIUS.md, padding: SPACING.sm, marginTop: SPACING.sm },
  statusText: { ...TYPE.label, flex: 1 },
  stepper: { flexDirection: 'row', marginTop: SPACING.sm },
  stepCol: { flex: 1, alignItems: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  stepLine: { flex: 1, height: 2 },
  stepDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stepLabel: { ...TYPE.caption, fontSize: 10, color: theme.textMuted, marginTop: 4 },
  moneyRow: {
    flexDirection: 'row', marginTop: SPACING.sm, paddingVertical: SPACING.sm,
    backgroundColor: theme.surface, borderRadius: RADIUS.md,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: SPACING.sm },
  action: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: ACCENT.tintStrong,
  },
  actionText: { ...TYPE.label, color: ACCENT.primary },
  receipts: { marginTop: SPACING.sm, gap: 6 },
  receipt: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: theme.surface, borderRadius: RADIUS.sm, padding: 10,
  },
  receiptAmount: { ...TYPE.label, color: theme.text },
  center: { alignItems: 'center', justifyContent: 'center', padding: SPACING.xl, gap: 10 },
  emptyTitle: { ...TYPE.heading, color: theme.text },
  info: { ...TYPE.label, color: theme.textSecondary, textAlign: 'center' },
});
