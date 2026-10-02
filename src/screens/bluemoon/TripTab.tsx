import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ACCENT, SPACING, RADIUS, TYPE } from '../../theme';
import type { BlueMoonTrip, RosterEntry } from '../../api';
import { Pill, money, formatWhen, formatDate } from './shared';

// What the trip is and what it costs, with one clear way to book. The viewer's
// own tickets live in the My Tickets tab; this tab only points to them.
export default function TripTab({ trip, roster, theme, myTickets, onBook, onViewTickets }: {
  trip: BlueMoonTrip; roster: RosterEntry[]; theme: any; myTickets: number;
  onBook: () => void; onViewTickets: () => void;
}) {
  const [showPeople, setShowPeople] = useState(false);
  const s = styles(theme);
  const canBook = !trip.closed && trip.seatsLeft !== 0;

  return (
    <>
      {/* Summary */}
      <View style={s.card}>
        <Text style={s.tripName}>{trip.name}</Text>
        {trip.nameEnglish ? <Text style={s.sub}>{trip.nameEnglish}</Text> : null}

        <View style={s.facts}>
          <Fact icon="location-outline" label="இடம்" value={trip.destination} theme={theme} />
          <Fact icon="calendar-outline" label="தேதி" value={formatDate(trip.date)} theme={theme} />
          <Fact icon="flag-outline" label="புறப்படும் இடம்" value={trip.venue} theme={theme} />
          <Fact icon="time-outline" label="புறப்பாடு" value={formatWhen(trip.departureTime)} theme={theme} />
          <Fact icon="home-outline" label="திரும்புதல்" value={formatWhen(trip.returnTime)} theme={theme} />
        </View>

        {trip.totalSeats != null && (
          <View style={s.seatBox}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={s.seatText}>
                {trip.seatsLeft === 0 ? 'இருக்கைகள் நிரம்பிவிட்டன' : `${trip.seatsLeft} இருக்கைகள் மீதம்`}
              </Text>
              <Text style={s.seatMuted}>{trip.accepted} / {trip.totalSeats} உறுதி</Text>
            </View>
            <View style={s.barTrack}>
              <View style={[s.barFill, { width: `${Math.min(100, (trip.accepted / Math.max(trip.totalSeats, 1)) * 100)}%` }]} />
            </View>
          </View>
        )}
      </View>

      {/* Price */}
      {trip.price.total > 0 && (
        <View style={s.card}>
          <View style={s.priceHead}>
            <Text style={s.title}>கட்டணம் (ஒருவருக்கு)</Text>
            <Text style={s.priceBig}>{money(trip.price.total)}</Text>
          </View>
          {trip.price.lines.map(l => (
            <View key={l.id} style={s.line}>
              <Text style={s.lineName} numberOfLines={2}>
                {l.name}{l.quantity !== 1 ? ` × ${l.quantity}` : ''}
              </Text>
              <Text style={s.lineTotal}>{money(l.total)}</Text>
            </View>
          ))}
          {trip.price.gstAmount > 0 && (
            <Text style={s.gstNote}>GST {money(trip.price.gstAmount)} உட்பட</Text>
          )}
        </View>
      )}

      {/* The one action */}
      {canBook ? (
        <TouchableOpacity onPress={onBook} activeOpacity={0.85} style={s.bookBtn}>
          <Ionicons name="ticket-outline" size={20} color="#FFFFFF" />
          <Text style={s.bookText}>டிக்கெட் பதிவு செய்</Text>
        </TouchableOpacity>
      ) : (
        <View style={[s.card, s.closed]}>
          <Ionicons name="lock-closed-outline" size={18} color={theme.textMuted} />
          <Text style={s.closedText}>{trip.closed ? 'இந்த பயணத்திற்கான பதிவு முடிந்தது' : 'இருக்கைகள் நிரம்பிவிட்டன'}</Text>
        </View>
      )}

      {myTickets > 0 && (
        <TouchableOpacity onPress={onViewTickets} activeOpacity={0.7} style={s.mineBanner}>
          <Ionicons name="checkmark-circle" size={20} color="#34D399" />
          <Text style={s.mineText}>இந்த பயணத்தில் உங்களுக்கு {myTickets} டிக்கெட் உள்ளது</Text>
          <Text style={s.mineLink}>பார்க்க ›</Text>
        </TouchableOpacity>
      )}

      {/* Who is going — folded away so it does not crowd the page */}
      {roster.length > 0 && (
        <View style={s.card}>
          <TouchableOpacity onPress={() => setShowPeople(v => !v)} activeOpacity={0.7} style={s.peopleHead}>
            <Ionicons name="people-outline" size={18} color={theme.textSecondary} />
            <Text style={[s.title, { flex: 1, marginBottom: 0 }]}>பயணிகள் ({roster.length})</Text>
            <Ionicons name={showPeople ? 'chevron-up' : 'chevron-down'} size={18} color={theme.textMuted} />
          </TouchableOpacity>
          {showPeople && roster.map((r, i) => (
            <View key={r.id} style={[s.person, i === 0 && { marginTop: SPACING.sm }]}>
              <Text style={s.personIndex}>{i + 1}</Text>
              <Text style={s.personName} numberOfLines={1}>{r.name}</Text>
              <Pill status={r.status} />
            </View>
          ))}
        </View>
      )}
    </>
  );
}

function Fact({ icon, label, value, theme }: { icon: any; label: string; value: string | null | undefined; theme: any }) {
  if (!value) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
      <Ionicons name={icon} size={16} color={ACCENT.primary} />
      <Text style={{ ...TYPE.caption, color: theme.textMuted, width: 104 }}>{label}</Text>
      <Text style={{ ...TYPE.label, color: theme.text, flex: 1 }}>{value}</Text>
    </View>
  );
}

const styles = (theme: any) => StyleSheet.create({
  card: {
    backgroundColor: theme.card, borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, padding: SPACING.md,
  },
  tripName: { ...TYPE.title, fontSize: 21, color: theme.text },
  sub: { ...TYPE.caption, color: theme.textMuted, marginTop: 2 },
  facts: { marginTop: SPACING.sm },
  seatBox: { marginTop: SPACING.sm, backgroundColor: theme.surface, borderRadius: RADIUS.md, padding: SPACING.sm },
  seatText: { ...TYPE.bodyStrong, fontSize: 14, color: theme.text },
  seatMuted: { ...TYPE.caption, color: theme.textMuted },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: theme.background, marginTop: 8, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3, backgroundColor: ACCENT.primary },
  title: { ...TYPE.heading, color: theme.text, marginBottom: SPACING.sm },
  priceHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 4 },
  priceBig: { ...TYPE.title, fontSize: 22, color: ACCENT.primary },
  line: {
    flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider,
  },
  lineName: { ...TYPE.label, color: theme.textSecondary, flex: 1 },
  lineTotal: { ...TYPE.label, color: theme.text },
  gstNote: { ...TYPE.caption, fontSize: 11, color: theme.textMuted, textAlign: 'right', marginTop: 4 },
  bookBtn: {
    flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: ACCENT.primary, borderRadius: RADIUS.md, paddingVertical: 16,
  },
  bookText: { ...TYPE.bodyStrong, fontSize: 16, color: '#FFFFFF' },
  closed: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
  closedText: { ...TYPE.bodyStrong, color: theme.textSecondary },
  mineBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(52,211,153,0.12)', borderRadius: RADIUS.md, padding: SPACING.sm,
  },
  mineText: { ...TYPE.label, color: theme.text, flex: 1 },
  mineLink: { ...TYPE.bodyStrong, color: ACCENT.primary },
  peopleHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7 },
  personIndex: { ...TYPE.caption, color: theme.textMuted, width: 20 },
  personName: { ...TYPE.label, color: theme.text, flex: 1 },
});
