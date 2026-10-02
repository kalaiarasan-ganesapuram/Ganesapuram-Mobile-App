import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useToast } from '../../context/ToastContext';
import { ACCENT, SPACING, RADIUS, TYPE } from '../../theme';
import {
  setBookingStatus, resendDocument, logError,
  type BlueMoonTrip, type RosterEntry, type Collection,
} from '../../api';
import { Chips, Pill, Stat, BillingPanel, DocLink, money } from './shared';
import { BookingSheet, PaymentSheet, type EditableBooking, type PaymentTarget } from './sheets';
import TripSetup from './TripSetup';

type Section = 'bookings' | 'setup';
type Filter = 'Pending Acceptance' | 'Accepted' | 'Rejected' | 'Cancelled' | 'All';
const FILTER_TA: Record<Filter, string> = {
  'Pending Acceptance': 'காத்திருப்பு', Accepted: 'உறுதி', Rejected: 'நிராகரிப்பு', Cancelled: 'ரத்து', All: 'அனைத்தும்',
};
type Action = 'Accepted' | 'Rejected' | 'Cancelled';

// Blue Moon admin desk, entirely in the app (no Salesforce login needed):
//   பதிவுகள் — accept / reject / cancel bookings, take advances and payments,
//              correct details, and re-send invoices or receipts
//   பயண அமைப்பு — add and edit trips, open or close them, edit price items
// The server re-checks IsBlueMoonAdmin__c on every call.
export default function AdminTab({ trip, roster, collection, theme, onChanged }: {
  trip: BlueMoonTrip | null; roster: RosterEntry[]; collection: Collection | null; theme: any; onChanged: () => void;
}) {
  const { showToast } = useToast();
  const [section, setSection] = useState<Section>(trip ? 'bookings' : 'setup');
  const [filter, setFilter] = useState<Filter>(trip && trip.pending > 0 ? 'Pending Acceptance' : 'Accepted');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; action: Action } | null>(null);
  const [payment, setPayment] = useState<PaymentTarget | null>(null);
  const [editing, setEditing] = useState<EditableBooking | null>(null);

  const s = styles(theme);
  const list = filter === 'All' ? roster : roster.filter(r => r.status === filter);

  const decide = async (entry: RosterEntry, status: Action) => {
    setBusyId(entry.id);
    setConfirm(null);
    try {
      const res = await setBookingStatus(entry.id, status);
      if (res.success) {
        const done = { Accepted: 'ஏற்றுக்கொள்ளப்பட்டது', Rejected: 'நிராகரிக்கப்பட்டது', Cancelled: 'ரத்து செய்யப்பட்டது' }[status];
        showToast(`${entry.name} — ${done}`, 'success');
        onChanged();
      } else showToast(res.message || 'தோல்வி', 'error');
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'தோல்வி', 'error');
      logError('Blue Moon Status Failed', `${entry.id} → ${status}: ${e?.message}`);
    } finally {
      setBusyId(null);
    }
  };

  const resendInvoice = async (invoiceId: string) => {
    try {
      const res = await resendDocument(invoiceId);
      if (res.success) showToast('விலைப்பட்டியல் மீண்டும் அனுப்பப்பட்டது', 'success');
      else showToast(res.message || 'தோல்வி', 'error');
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'தோல்வி', 'error');
    }
  };

  const openPayment = (entry: RosterEntry, receipt?: PaymentTarget['receipt']) => {
    if (!trip) return;
    setPayment({
      bookingId: entry.id,
      bookingName: entry.name,
      balance: entry.billing ? entry.billing.balance : trip.price.total,
      isAdvance: entry.status !== 'Accepted',
      receipt,
    });
  };

  return (
    <>
      <Chips<Section>
        options={['bookings', 'setup']}
        value={section}
        onChange={setSection}
        theme={theme}
        labels={{ bookings: 'பதிவுகள்', setup: 'பயண அமைப்பு' }}
      />

      {section === 'setup' ? (
        <TripSetup theme={theme} onChanged={onChanged} />
      ) : !trip ? (
        <View style={s.center}>
          <Ionicons name="bus-outline" size={30} color={theme.textMuted} />
          <Text style={s.info}>மேலே ஒரு பயணத்தைத் தேர்ந்தெடுக்கவும்</Text>
        </View>
      ) : (
        <>
          {collection && (
            <View style={s.card}>
              <Text style={s.title}>வசூல் · {trip.name}</Text>
              <View style={{ flexDirection: 'row' }}>
                <Stat label="விலைப்பட்டியல்" value={money(collection.invoiced)} theme={theme} />
                <Stat label="வசூலானது" value={money(collection.collected)} theme={theme} tint="#34D399" />
                <Stat label="நிலுவை" value={money(collection.outstanding)} theme={theme} tint="#F87171" />
              </View>
              <Text style={s.note}>
                {collection.invoices} விலைப்பட்டியல்கள்
                {collection.advances > 0 ? ` · முன்பணம் ${money(collection.advances)}` : ''}
                {collection.awaitingInvoice > 0 ? ` · ${collection.awaitingInvoice} அனுப்ப காத்திருக்கிறது` : ''}
              </Text>
            </View>
          )}

          <Chips<Filter>
            options={['Pending Acceptance', 'Accepted', 'Rejected', 'Cancelled', 'All']}
            value={filter}
            onChange={setFilter}
            theme={theme}
            labels={{
              ...FILTER_TA,
              'Pending Acceptance': `${FILTER_TA['Pending Acceptance']} (${trip.pending})`,
              Accepted: `${FILTER_TA.Accepted} (${trip.accepted})`,
            }}
          />

          {list.length === 0 ? (
            <View style={s.center}>
              <Ionicons name="checkmark-done-outline" size={30} color={theme.textMuted} />
              <Text style={s.info}>இங்கு எதுவும் இல்லை</Text>
            </View>
          ) : list.map(entry => {
            const pending = entry.status === 'Pending Acceptance';
            const accepted = entry.status === 'Accepted';
            const closed = !pending && !accepted;
            const asking = confirm?.id === entry.id ? confirm.action : null;
            return (
              <View key={entry.id} style={s.card}>
                <View style={s.head}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{entry.name}{entry.isMember ? '  ★' : ''}</Text>
                    <Text style={s.meta} numberOfLines={2}>{[entry.mobile, entry.email].filter(Boolean).join(' · ') || '—'}</Text>
                    <Text style={s.meta}>
                      {[
                        entry.age ? `${entry.age} வயது` : null,
                        entry.gender,
                        entry.source,
                        entry.registeredBy && entry.registeredBy !== entry.name ? `பதிவு: ${entry.registeredBy}` : null,
                      ].filter(Boolean).join(' · ')}
                    </Text>
                    {entry.acceptedBy ? <Text style={s.meta}>ஏற்றவர்: {entry.acceptedBy}</Text> : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 8 }}>
                    <Pill status={entry.status} />
                    <TouchableOpacity onPress={() => setEditing({ ...entry })} hitSlop={8} activeOpacity={0.6} style={s.editBtn}>
                      <Ionicons name="create-outline" size={14} color={ACCENT.primary} />
                      <Text style={{ ...TYPE.micro, color: ACCENT.primary }}>திருத்து</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {entry.mobile ? (
                  <TouchableOpacity onPress={() => Linking.openURL(`tel:${entry.mobile}`)} style={s.call} activeOpacity={0.6}>
                    <Ionicons name="call-outline" size={14} color={ACCENT.primary} />
                    <Text style={{ ...TYPE.label, color: ACCENT.primary }}>{entry.mobile}</Text>
                  </TouchableOpacity>
                ) : null}

                {!closed && (
                  <View style={s.actions}>
                    {busyId === entry.id ? (
                      <ActivityIndicator color={ACCENT.primary} />
                    ) : asking ? (
                      <>
                        <ActionBtn
                          label={asking === 'Rejected' ? 'உறுதியாக நிராகரி' : 'உறுதியாக ரத்து'}
                          icon="close" tint="#F87171" solid onPress={() => decide(entry, asking)}
                        />
                        <ActionBtn label="வேண்டாம்" icon="arrow-undo-outline" tint={theme.textMuted} onPress={() => setConfirm(null)} />
                      </>
                    ) : pending ? (
                      <>
                        <ActionBtn label="ஏற்கவும்" icon="checkmark" tint="#34D399" solid onPress={() => decide(entry, 'Accepted')} />
                        <ActionBtn label="நிராகரி" icon="close" tint="#F87171" onPress={() => setConfirm({ id: entry.id, action: 'Rejected' })} />
                      </>
                    ) : (
                      <ActionBtn label="பதிவை ரத்து செய்" icon="ban-outline" tint="#F87171" onPress={() => setConfirm({ id: entry.id, action: 'Cancelled' })} />
                    )}
                  </View>
                )}

                {entry.ticketUrl && (
                  <View style={{ flexDirection: 'row', marginTop: SPACING.sm }}>
                    <DocLink icon="ticket-outline" label="Ticket" url={entry.ticketUrl} />
                  </View>
                )}
                <BillingPanel
                  billing={entry.billing}
                  theme={theme}
                  onAddPayment={closed || trip.price.total <= 0 ? undefined : () => openPayment(entry)}
                  onEditReceipt={r => openPayment(entry, r)}
                  onResendInvoice={entry.billing ? () => resendInvoice(entry.billing!.invoiceId) : undefined}
                />
              </View>
            );
          })}
        </>
      )}

      <PaymentSheet
        target={payment}
        theme={theme}
        onClose={() => setPayment(null)}
        onSaved={() => { setPayment(null); onChanged(); }}
      />
      <BookingSheet
        booking={editing}
        theme={theme}
        onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); onChanged(); }}
      />
    </>
  );
}

function ActionBtn({ label, icon, tint, solid, onPress }: {
  label: string; icon: any; tint: string; solid?: boolean; onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={{
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        paddingVertical: 11, borderRadius: RADIUS.md,
        backgroundColor: solid ? tint : 'transparent', borderWidth: solid ? 0 : 1, borderColor: tint,
      }}
    >
      <Ionicons name={icon} size={16} color={solid ? '#FFFFFF' : tint} />
      <Text style={{ ...TYPE.bodyStrong, fontSize: 14, color: solid ? '#FFFFFF' : tint }}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = (theme: any) => StyleSheet.create({
  card: {
    backgroundColor: theme.card, borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, padding: SPACING.md,
  },
  title: { ...TYPE.heading, color: theme.text, marginBottom: SPACING.sm },
  note: { ...TYPE.caption, fontSize: 11, color: theme.textMuted, textAlign: 'center', marginTop: SPACING.sm },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  name: { ...TYPE.bodyStrong, color: theme.text },
  meta: { ...TYPE.caption, color: theme.textMuted, marginTop: 2 },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  call: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: SPACING.sm, alignSelf: 'flex-start' },
  actions: { flexDirection: 'row', gap: 10, marginTop: SPACING.md, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center', padding: SPACING.xl, gap: 10 },
  info: { ...TYPE.label, color: theme.textSecondary, textAlign: 'center' },
});
