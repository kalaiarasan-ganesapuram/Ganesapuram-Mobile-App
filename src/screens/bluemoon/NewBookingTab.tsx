import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ACCENT, SPACING, RADIUS, TYPE } from '../../theme';
import { registerBlueMoon, logError, type BlueMoonTrip, type RosterEntry } from '../../api';
import { Field, Chips, money, formatDate, GENDERS, GENDER_TA } from './shared';

type Who = 'self' | 'other';

// Booking a ticket as three numbered steps: who is travelling, their details,
// and a confirmation showing exactly what will be booked and what it costs.
// Booking for oneself takes name, phone, email and age from Salesforce; age is
// locked when the member's date of birth is known.
export default function NewBookingTab({ trip, roster, viewerAge, theme, onBooked, onViewTickets }: {
  trip: BlueMoonTrip; roster: RosterEntry[]; viewerAge: number | null; theme: any;
  onBooked: () => void; onViewTickets?: () => void;
}) {
  const { member, isLoggedIn } = useAuth();
  const { showToast } = useToast();

  const [who, setWho] = useState<Who>(isLoggedIn ? 'self' : 'other');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<string | null>(null);
  const [emergency, setEmergency] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookedName, setBookedName] = useState<string | null>(null);

  useEffect(() => { setBookedName(null); }, [trip.id]);

  const forSelf = isLoggedIn && who === 'self';
  const ageLocked = forSelf && viewerAge != null;
  useEffect(() => { setAge(ageLocked ? String(viewerAge) : ''); }, [ageLocked, viewerAge]);
  const alreadySelf = roster.some(r => r.isSelf && r.status !== 'Rejected' && r.status !== 'Cancelled');
  const travellerName = forSelf ? member?.name : name.trim();

  const submit = async () => {
    if (!forSelf) {
      if (!name.trim()) return showToast('பெயரை உள்ளிடவும்', 'error');
      if (!/^[a-zA-Z ]+$/.test(name.trim())) return showToast('பெயரில் ஆங்கில எழுத்துகள் மட்டும்', 'error');
      if (!/^\d{10}$/.test(mobile.trim())) return showToast('10 இலக்க கைபேசி எண் உள்ளிடவும்', 'error');
    }
    if (!ageLocked && age && !/^\d{1,3}$/.test(age)) return showToast('சரியான வயதை உள்ளிடவும்', 'error');

    setSubmitting(true);
    try {
      const res = await registerBlueMoon(trip.id, {
        forSelf,
        ...(forSelf ? {} : { name: name.trim(), mobile: mobile.trim(), email: email.trim() || undefined }),
        age: !ageLocked && age ? parseInt(age, 10) : null,
        gender,
        emergencyContact: emergency.trim() || undefined,
      });
      if (res.success) {
        setBookedName(travellerName || '');
        setName(''); setMobile(''); setEmail(''); setGender(null); setEmergency('');
        if (!ageLocked) setAge('');
        onBooked();
      } else {
        showToast(res.message || 'பதிவு தோல்வி', 'error');
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const message = err?.response?.data?.message;
      if (status === 401) showToast('மீண்டும் உள்நுழையவும் (OTP)', 'error');
      else showToast(message || 'பதிவு தோல்வி', 'error');
      logError('Blue Moon Register Failed', `Status:${status ?? 'N/A'} | ${message ?? err?.message}`, member?.id);
    } finally {
      setSubmitting(false);
    }
  };

  const s = styles(theme);

  if (trip.closed || trip.seatsLeft === 0) {
    return (
      <View style={[s.card, s.center]}>
        <Ionicons name={trip.closed ? 'lock-closed-outline' : 'close-circle-outline'} size={34} color={theme.textMuted} />
        <Text style={s.bigText}>{trip.closed ? 'இந்த பயணத்திற்கான பதிவு முடிந்தது' : 'இருக்கைகள் நிரம்பிவிட்டன'}</Text>
      </View>
    );
  }

  // ── Done ──────────────────────────────────────────────────────────────────
  if (bookedName !== null) {
    return (
      <View style={[s.card, s.center]}>
        <Ionicons name="checkmark-circle" size={52} color="#34D399" />
        <Text style={s.bigText}>பதிவு பெறப்பட்டது!</Text>
        <Text style={s.doneSub}>{bookedName} — {trip.name}</Text>
        <View style={s.nextBox}>
          <NextStep n="1" text="Blue Moon குழு உங்கள் பதிவை ஏற்றுக்கொள்ளும்" theme={theme} />
          <NextStep n="2" text="டிக்கெட் மற்றும் விலைப்பட்டியல் மின்னஞ்சலில் வரும்" theme={theme} />
          <NextStep n="3" text="கட்டணம் செலுத்தியதும் ரசீது அனுப்பப்படும்" theme={theme} />
        </View>
        {onViewTickets && (
          <TouchableOpacity onPress={onViewTickets} activeOpacity={0.85} style={[s.btn, { alignSelf: 'stretch' }]}>
            <Text style={s.btnText}>என் டிக்கெட்டுகளைப் பார்க்க</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={() => setBookedName(null)} activeOpacity={0.6}>
          <Text style={s.again}>மற்றொருவருக்கு பதிவு செய்</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <>
      {/* Step 1 — who */}
      {isLoggedIn && (
        <View style={s.card}>
          <StepTitle n="1" title="யார் பயணம் செய்கிறார்?" theme={theme} />
          <View style={s.whoRow}>
            <WhoCard
              icon="person" title="நானே" sub="என் விவரங்கள்"
              on={who === 'self'} onPress={() => setWho('self')} theme={theme}
            />
            <WhoCard
              icon="people" title="மற்றவர்" sub="குடும்பம் / நண்பர்"
              on={who === 'other'} onPress={() => setWho('other')} theme={theme}
            />
          </View>
        </View>
      )}

      {/* Step 2 — details */}
      <View style={s.card}>
        <StepTitle n={isLoggedIn ? '2' : '1'} title="பயணியின் விவரங்கள்" theme={theme} />

        {forSelf ? (
          alreadySelf ? (
            <View style={s.notice}>
              <Ionicons name="information-circle-outline" size={20} color="#F59E0B" />
              <Text style={s.noticeText}>நீங்கள் இந்த பயணத்திற்கு ஏற்கனவே பதிவு செய்துள்ளீர்கள். மற்றவருக்கு பதிவு செய்ய "மற்றவர்" என்பதைத் தேர்ந்தெடுக்கவும்.</Text>
            </View>
          ) : (
            <View style={s.selfBox}>
              <Ionicons name="person-circle-outline" size={34} color={ACCENT.primary} />
              <View style={{ flex: 1 }}>
                <Text style={s.selfName}>{member?.name}</Text>
                <Text style={s.selfSub}>{[member?.phone, member?.email].filter(Boolean).join(' · ')}</Text>
              </View>
            </View>
          )
        ) : (
          <>
            <Field label="பெயர் (ஆங்கிலத்தில்)" icon="person-outline" placeholder="e.g. Ravi Kumar" value={name} onChange={setName} theme={theme} />
            <Field label="கைபேசி எண்" icon="call-outline" placeholder="10 இலக்கம்" value={mobile} onChange={setMobile} theme={theme} keyboardType="number-pad" maxLength={10} />
            <Field label="மின்னஞ்சல் — டிக்கெட் இதற்கு அனுப்பப்படும்" icon="mail-outline" placeholder="name@gmail.com" value={email} onChange={setEmail} theme={theme} keyboardType="email-address" />
          </>
        )}

        {!(forSelf && alreadySelf) && (
          <>
            <Field
              icon="hourglass-outline"
              label={ageLocked ? 'வயது — பிறந்த தேதியிலிருந்து' : 'வயது (விருப்பம்)'}
              placeholder="வயது"
              value={age}
              onChange={setAge}
              theme={theme}
              keyboardType="number-pad"
              maxLength={3}
              editable={!ageLocked}
            />
            <Text style={s.label}>பாலினம் (விருப்பம்)</Text>
            <View style={{ marginBottom: SPACING.sm }}>
              <Chips options={GENDERS} value={gender} onChange={g => setGender(g === gender ? null : g)} theme={theme} labels={GENDER_TA} />
            </View>
            <Field label="அவசர தொடர்பு எண் (விருப்பம்)" icon="medkit-outline" placeholder="குடும்ப உறுப்பினர் எண்" value={emergency} onChange={setEmergency} theme={theme} keyboardType="phone-pad" maxLength={15} />
          </>
        )}
      </View>

      {/* Step 3 — confirm */}
      {!(forSelf && alreadySelf) && (
        <View style={s.card}>
          <StepTitle n={isLoggedIn ? '3' : '2'} title="உறுதிப்படுத்தி பதிவு செய்" theme={theme} />
          <View style={s.summary}>
            <SummaryRow label="பயணம்" value={trip.name} theme={theme} />
            <SummaryRow label="தேதி" value={formatDate(trip.date) ?? '-'} theme={theme} />
            <SummaryRow label="பயணி" value={travellerName || '—'} theme={theme} />
            {trip.price.total > 0 && <SummaryRow label="கட்டணம்" value={money(trip.price.total)} theme={theme} strong />}
          </View>
          <Text style={s.payNote}>இப்போது பணம் செலுத்த வேண்டாம். ஏற்றுக்கொண்ட பிறகு விலைப்பட்டியல் அனுப்பப்படும்.</Text>
          <TouchableOpacity onPress={submit} disabled={submitting} activeOpacity={0.85} style={s.btn}>
            {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.btnText}>டிக்கெட் பதிவு செய்</Text>}
          </TouchableOpacity>
        </View>
      )}
    </>
  );
}

function StepTitle({ n, title, theme }: { n: string; title: string; theme: any }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: SPACING.sm }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: ACCENT.primary, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ ...TYPE.label, color: '#FFFFFF' }}>{n}</Text>
      </View>
      <Text style={{ ...TYPE.heading, color: theme.text, flex: 1 }}>{title}</Text>
    </View>
  );
}

function WhoCard({ icon, title, sub, on, onPress, theme }: {
  icon: any; title: string; sub: string; on: boolean; onPress: () => void; theme: any;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={{
        flex: 1, alignItems: 'center', gap: 4, paddingVertical: SPACING.md, borderRadius: RADIUS.md,
        borderWidth: 2, borderColor: on ? ACCENT.primary : theme.border,
        backgroundColor: on ? ACCENT.tintStrong : theme.surface,
      }}
    >
      <Ionicons name={on ? icon : `${icon}-outline`} size={26} color={on ? ACCENT.primary : theme.textMuted} />
      <Text style={{ ...TYPE.bodyStrong, color: on ? ACCENT.primary : theme.text }}>{title}</Text>
      <Text style={{ ...TYPE.caption, fontSize: 11, color: theme.textMuted }}>{sub}</Text>
    </TouchableOpacity>
  );
}

function SummaryRow({ label, value, theme, strong }: { label: string; value: string; theme: any; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 5 }}>
      <Text style={{ ...TYPE.label, color: theme.textMuted }}>{label}</Text>
      <Text style={{ ...(strong ? TYPE.bodyStrong : TYPE.label), color: strong ? ACCENT.primary : theme.text, flex: 1, textAlign: 'right' }} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function NextStep({ n, text, theme }: { n: string; text: string; theme: any }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
      <Text style={{ ...TYPE.label, color: ACCENT.primary, width: 16 }}>{n}</Text>
      <Text style={{ ...TYPE.label, color: theme.textSecondary, flex: 1 }}>{text}</Text>
    </View>
  );
}

const styles = (theme: any) => StyleSheet.create({
  card: {
    backgroundColor: theme.card, borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, padding: SPACING.md,
  },
  whoRow: { flexDirection: 'row', gap: SPACING.sm },
  selfBox: {
    flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: ACCENT.tintSoft,
    borderRadius: RADIUS.md, padding: SPACING.sm, marginBottom: SPACING.sm,
  },
  selfName: { ...TYPE.bodyStrong, color: theme.text },
  selfSub: { ...TYPE.caption, color: theme.textSecondary, marginTop: 1 },
  notice: {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: 'rgba(245,158,11,0.12)',
    borderRadius: RADIUS.md, padding: SPACING.sm,
  },
  noticeText: { ...TYPE.label, color: theme.text, flex: 1 },
  label: { ...TYPE.caption, fontSize: 11, color: theme.textMuted, marginBottom: 6, marginLeft: 4 },
  summary: { backgroundColor: theme.surface, borderRadius: RADIUS.md, paddingHorizontal: SPACING.sm, paddingVertical: 6 },
  payNote: { ...TYPE.caption, color: theme.textMuted, marginTop: SPACING.sm, marginBottom: SPACING.sm },
  btn: {
    backgroundColor: ACCENT.primary, borderRadius: RADIUS.md,
    paddingVertical: 16, alignItems: 'center', justifyContent: 'center', minHeight: 52,
  },
  btnText: { ...TYPE.bodyStrong, fontSize: 16, color: '#FFFFFF' },
  center: { alignItems: 'center', gap: 8, paddingVertical: SPACING.lg },
  bigText: { ...TYPE.heading, color: theme.text, textAlign: 'center' },
  doneSub: { ...TYPE.label, color: theme.textSecondary, textAlign: 'center' },
  nextBox: {
    alignSelf: 'stretch', backgroundColor: theme.surface, borderRadius: RADIUS.md,
    padding: SPACING.sm, marginVertical: SPACING.sm,
  },
  again: { ...TYPE.bodyStrong, color: ACCENT.primary, marginTop: 6 },
});
