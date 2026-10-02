import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Modal, KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useToast } from '../../context/ToastContext';
import { ACCENT, SPACING, RADIUS, TYPE } from '../../theme';
import {
  updateBooking, addPayment, updateReceipt, deleteReceipt, resendDocument, logError,
  type BillingReceipt,
} from '../../api';
import { Field, Chips, money, today, GENDERS, GENDER_TA } from './shared';

const MODES = ['UPI', 'Cash', 'Bank Transfer', 'Card', 'Cheque'];

export function Sheet({ visible, onClose, theme, children }: {
  visible: boolean; onClose: () => void; theme: any; children: React.ReactNode;
}) {
  const s = styles(theme);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={s.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.grabber} />
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function SheetButton({ label, onPress, busy, theme, danger, outline }: {
  label: string; onPress: () => void; busy?: boolean; theme: any; danger?: boolean; outline?: boolean;
}) {
  const s = styles(theme);
  const tint = danger ? '#F87171' : ACCENT.primary;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={busy}
      activeOpacity={0.8}
      style={[s.btn, { backgroundColor: outline ? 'transparent' : tint, borderWidth: outline ? 1 : 0, borderColor: tint }]}
    >
      {busy ? <ActivityIndicator color={outline ? tint : '#FFFFFF'} /> : (
        <Text style={{ ...TYPE.bodyStrong, color: outline ? tint : '#FFFFFF' }}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

export interface EditableBooking {
  id: string; name: string; mobile?: string | null; email?: string | null; age?: number | null;
  gender?: string | null; emergencyContact?: string | null;
}

// Correct a booking's details. Members can do this for their own pending
// bookings, admins for any; the server enforces which.
export function BookingSheet({ booking, theme, onClose, onSaved }: {
  booking: EditableBooking | null; theme: any; onClose: () => void; onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<string | null>(null);
  const [emergency, setEmergency] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!booking) return;
    setName(booking.name ?? '');
    setMobile(booking.mobile ?? '');
    setEmail(booking.email ?? '');
    setAge(booking.age != null ? String(booking.age) : '');
    setGender(booking.gender && GENDERS.includes(booking.gender) ? booking.gender : null);
    setEmergency(booking.emergencyContact ?? '');
  }, [booking]);

  const save = async () => {
    if (!booking) return;
    if (!/^[a-zA-Z ]+$/.test(name.trim())) return showToast('பெயரில் ஆங்கில எழுத்துகள் மட்டும்', 'error');
    if (mobile && !/^\d{10}$/.test(mobile.trim())) return showToast('10 இலக்க கைபேசி எண் உள்ளிடவும்', 'error');
    if (age && !/^\d{1,3}$/.test(age)) return showToast('சரியான வயதை உள்ளிடவும்', 'error');

    setSaving(true);
    try {
      const res = await updateBooking(booking.id, {
        name: name.trim(),
        mobile: mobile.trim() || undefined,
        email: email.trim() || undefined,
        age: age ? parseInt(age, 10) : null,
        gender,
        emergencyContact: emergency.trim() || undefined,
      });
      if (res.success) {
        showToast('பதிவு திருத்தப்பட்டது', 'success');
        onSaved();
      } else showToast(res.message || 'தோல்வி', 'error');
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'தோல்வி', 'error');
      logError('Blue Moon Booking Edit Failed', `${booking.id}: ${e?.message}`);
    } finally {
      setSaving(false);
    }
  };

  const s = styles(theme);
  return (
    <Sheet visible={!!booking} onClose={onClose} theme={theme}>
      <Text style={s.title}>பதிவை திருத்து</Text>
      <Field icon="person-outline" placeholder="பெயர் (English)" value={name} onChange={setName} theme={theme} />
      <Field icon="call-outline" placeholder="கைபேசி எண்" value={mobile} onChange={setMobile} theme={theme} keyboardType="number-pad" maxLength={10} />
      <Field icon="mail-outline" placeholder="மின்னஞ்சல்" value={email} onChange={setEmail} theme={theme} keyboardType="email-address" />
      <Field icon="hourglass-outline" placeholder="வயது (விருப்பம்)" value={age} onChange={setAge} theme={theme} keyboardType="number-pad" maxLength={3} />
      <Field icon="medkit-outline" placeholder="அவசர தொடர்பு எண் (விருப்பம்)" value={emergency} onChange={setEmergency} theme={theme} keyboardType="phone-pad" maxLength={15} />
      <View style={{ marginBottom: SPACING.sm }}>
        <Chips options={GENDERS} value={gender} onChange={g => setGender(g === gender ? null : g)} theme={theme} labels={GENDER_TA} />
      </View>
      <SheetButton label="சேமி" onPress={save} busy={saving} theme={theme} />
    </Sheet>
  );
}

export interface PaymentTarget {
  bookingId: string; bookingName: string; balance: number; isAdvance: boolean; receipt?: BillingReceipt;
}

// Record a payment (advance or later), or correct / delete / re-send a receipt.
// Every saved receipt is emailed at once.
export function PaymentSheet({ target, theme, onClose, onSaved }: {
  target: PaymentTarget | null; theme: any; onClose: () => void; onSaved: () => void;
}) {
  const { showToast } = useToast();
  const editing = target?.receipt;
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState('UPI');
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState<'save' | 'delete' | 'send' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    if (!target) return;
    const r = target.receipt;
    setAmount(r ? String(r.amount) : '');
    setMode(r?.mode ?? 'UPI');
    setDate(r?.date ?? today());
    setReference(r?.reference ?? '');
    setNotes(r?.notes ?? (target.isAdvance && !r ? 'Advance' : ''));
  }, [target]);

  // What the amount may rise to: the balance, plus this receipt's own amount
  // when correcting it.
  const limit = target ? target.balance + (editing?.amount ?? 0) : 0;

  const save = async () => {
    if (!target) return;
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return showToast('சரியான தொகையை உள்ளிடவும்', 'error');
    if (value > limit + 0.001) return showToast(`நிலுவை ${money(limit)} மட்டுமே`, 'error');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return showToast('தேதி YYYY-MM-DD வடிவில்', 'error');

    const payload = {
      amount: value, paymentMode: mode, paymentDate: date,
      referenceNo: reference.trim() || undefined, notes: notes.trim() || undefined,
    };
    setBusy('save');
    try {
      const res = editing ? await updateReceipt(editing.id, payload) : await addPayment(target.bookingId, payload);
      if (res.success) {
        showToast(res.emailed === false
          ? 'சேமிக்கப்பட்டது — ரசீது 15 நிமிடத்தில் அனுப்பப்படும்'
          : 'சேமிக்கப்பட்டது — ரசீது மின்னஞ்சலில் அனுப்பப்பட்டது', 'success');
        onSaved();
      } else showToast(res.message || 'தோல்வி', 'error');
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'தோல்வி', 'error');
      logError('Blue Moon Payment Failed', `${editing?.id ?? target.bookingId}: ${e?.message}`);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!editing) return;
    setBusy('delete');
    try {
      const res = await deleteReceipt(editing.id);
      if (res.success) { showToast('ரசீது நீக்கப்பட்டது', 'success'); onSaved(); }
      else showToast(res.message || 'தோல்வி', 'error');
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'தோல்வி', 'error');
    } finally {
      setBusy(null);
      setConfirmDelete(false);
    }
  };

  const resend = async () => {
    if (!editing) return;
    setBusy('send');
    try {
      const res = await resendDocument(editing.id);
      if (res.success) { showToast('ரசீது மீண்டும் அனுப்பப்பட்டது', 'success'); onSaved(); }
      else showToast(res.message || 'தோல்வி', 'error');
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'தோல்வி', 'error');
    } finally {
      setBusy(null);
    }
  };

  const s = styles(theme);
  return (
    <Sheet visible={!!target} onClose={onClose} theme={theme}>
      <Text style={s.title}>
        {editing ? `ரசீது · ${editing.number}` : target?.isAdvance ? 'முன்பணம் சேர்' : 'ரசீது சேர்'}
      </Text>
      {target && <Text style={s.meta}>{target.bookingName} · நிலுவை {money(target.balance)}</Text>}
      {editing?.emailed && (
        <Text style={[s.meta, { color: '#F59E0B' }]}>ஏற்கனவே அனுப்பப்பட்டது — திருத்தினால் திருத்திய ரசீது அனுப்பப்படும்</Text>
      )}

      <View style={{ height: SPACING.sm }} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Field icon="cash-outline" placeholder="தொகை" value={amount} onChange={setAmount} theme={theme} keyboardType="decimal-pad" />
        </View>
        {target && (
          <TouchableOpacity onPress={() => setAmount(String(limit))} style={s.fullBtn} activeOpacity={0.7}>
            <Text style={{ ...TYPE.label, color: ACCENT.primary }}>முழு</Text>
          </TouchableOpacity>
        )}
      </View>
      <View style={{ marginBottom: SPACING.sm }}>
        <Chips options={MODES} value={mode} onChange={setMode} theme={theme} />
      </View>
      <Field icon="calendar-outline" placeholder="தேதி (YYYY-MM-DD)" value={date} onChange={setDate} theme={theme} maxLength={10} />
      <Field icon="barcode-outline" placeholder="பரிவர்த்தனை எண் (UPI ref)" value={reference} onChange={setReference} theme={theme} />
      <Field icon="create-outline" placeholder="குறிப்பு (விருப்பம்)" value={notes} onChange={setNotes} theme={theme} />

      <SheetButton label="சேமித்து அனுப்பு" onPress={save} busy={busy === 'save'} theme={theme} />
      {editing && (
        <SheetButton label="ரசீதை மீண்டும் அனுப்பு" onPress={resend} busy={busy === 'send'} theme={theme} outline />
      )}
      {editing && !editing.emailed && (
        <SheetButton
          label={confirmDelete ? 'உறுதியாக நீக்கு' : 'ரசீதை நீக்கு'}
          onPress={() => (confirmDelete ? remove() : setConfirmDelete(true))}
          busy={busy === 'delete'}
          theme={theme}
          danger
          outline={!confirmDelete}
        />
      )}
    </Sheet>
  );
}

const styles = (theme: any) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: theme.background, borderTopLeftRadius: RADIUS.lg, borderTopRightRadius: RADIUS.lg,
    padding: SPACING.md, paddingBottom: SPACING.xl, maxHeight: '90%',
  },
  grabber: { width: 40, height: 4, borderRadius: 2, backgroundColor: theme.border, alignSelf: 'center', marginBottom: SPACING.sm },
  title: { ...TYPE.heading, color: theme.text, marginBottom: SPACING.xs },
  meta: { ...TYPE.caption, color: theme.textMuted, marginTop: 2 },
  fullBtn: {
    paddingHorizontal: 16, borderRadius: RADIUS.md, backgroundColor: ACCENT.tintStrong,
    alignItems: 'center', justifyContent: 'center', marginBottom: SPACING.sm,
  },
  btn: {
    borderRadius: RADIUS.md, marginTop: SPACING.sm,
    paddingVertical: 14, alignItems: 'center', justifyContent: 'center', minHeight: 50,
  },
});
