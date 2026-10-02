import React from 'react';
import { View, Text, TextInput, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ACCENT, RADIUS, SPACING, TYPE } from '../../theme';
import type { Billing, BillingReceipt } from '../../api';

export function money(v: number | null | undefined) {
  const n = typeof v === 'number' ? v : 0;
  return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

export function formatWhen(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function formatDate(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const GENDERS = ['Male', 'Female'];
export const GENDER_TA: Record<string, string> = { Male: 'ஆண்', Female: 'பெண்' };

export const STATUS_TA: Record<string, string> = {
  'Pending Acceptance': 'காத்திருப்பு',
  Accepted: 'உறுதி',
  Rejected: 'நிராகரிப்பு',
  Cancelled: 'ரத்து',
};

const STATUS_TINT: Record<string, string> = {
  'Pending Acceptance': '#F59E0B',
  Accepted: '#34D399',
  Rejected: '#F87171',
  Cancelled: '#94A3B8',
  Paid: '#34D399',
  'Partially Paid': '#F59E0B',
  Unpaid: '#F87171',
};

export function Pill({ label, status }: { label?: string; status: string }) {
  const tint = STATUS_TINT[status] ?? ACCENT.primary;
  return (
    <View style={{
      paddingHorizontal: 9, paddingVertical: 3, borderRadius: RADIUS.full,
      backgroundColor: tint + '22', alignSelf: 'flex-start',
    }}>
      <Text style={{ ...TYPE.micro, color: tint }}>{label ?? STATUS_TA[status] ?? status}</Text>
    </View>
  );
}

export function Stat({ label, value, theme, tint }: { label: string; value: string | number; theme: any; tint?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text style={{ ...TYPE.heading, color: tint ?? theme.text }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={{ ...TYPE.caption, fontSize: 10, color: theme.textMuted }}>{label}</Text>
    </View>
  );
}

export function Field({ icon, placeholder, value, onChange, theme, keyboardType, maxLength, editable = true, label }: any) {
  return (
    <View style={{ marginBottom: SPACING.sm }}>
      {label ? <Text style={{ ...TYPE.caption, fontSize: 11, color: theme.textMuted, marginBottom: 4, marginLeft: 4 }}>{label}</Text> : null}
      <View style={{
        flexDirection: 'row', alignItems: 'center', gap: 10,
        backgroundColor: theme.surface, borderRadius: RADIUS.md,
        paddingHorizontal: 14, paddingVertical: 13,
        opacity: editable ? 1 : 0.6,
      }}>
        <Ionicons name={icon} size={17} color={theme.textMuted} />
        <TextInput
          style={{ flex: 1, color: theme.text, ...TYPE.body, paddingVertical: 0 }}
          placeholder={placeholder}
          placeholderTextColor={theme.textMuted}
          value={value}
          onChangeText={onChange}
          keyboardType={keyboardType}
          maxLength={maxLength}
          editable={editable}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {!editable && <Ionicons name="lock-closed-outline" size={14} color={theme.textMuted} />}
      </View>
    </View>
  );
}

// Row of pill-shaped choices; used for trips, genders, payment modes, filters.
export function Chips<T extends string>({ options, value, onChange, theme, labels }: {
  options: T[]; value: T | null; onChange: (v: T) => void; theme: any; labels?: Record<string, string>;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(o => {
        const on = o === value;
        return (
          <TouchableOpacity
            key={o}
            onPress={() => onChange(o)}
            activeOpacity={0.7}
            style={{
              paddingHorizontal: 13, paddingVertical: 8, borderRadius: RADIUS.full,
              backgroundColor: on ? ACCENT.primary : theme.surface,
            }}
          >
            <Text style={{ ...TYPE.label, color: on ? '#FFFFFF' : theme.textSecondary }}>{labels?.[o] ?? o}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function DocLink({ icon, label, url, onPress, tint = ACCENT.primary }: {
  icon: any; label: string; url?: string; onPress?: () => void; tint?: string;
}) {
  return (
    <TouchableOpacity
      onPress={onPress ?? (() => url && Linking.openURL(url))}
      activeOpacity={0.7}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 6,
        paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full,
        backgroundColor: tint + '22',
      }}
    >
      <Ionicons name={icon} size={14} color={tint} />
      <Text style={{ ...TYPE.label, color: tint }}>{label}</Text>
    </TouchableOpacity>
  );
}

// What a booking costs, what has been paid, and every receipt with its PDF.
// Admin mode (handlers given) adds: record a payment, edit a receipt, and send
// the invoice again. A Draft invoice only holds an advance taken before the
// booking was accepted — it has no number or PDF yet.
export function BillingPanel({ billing, theme, onAddPayment, onEditReceipt, onResendInvoice }: {
  billing: Billing | null | undefined; theme: any;
  onAddPayment?: () => void; onEditReceipt?: (r: BillingReceipt) => void; onResendInvoice?: () => void;
}) {
  const s = panelStyles(theme);
  if (!billing) {
    return onAddPayment ? (
      <View style={[s.links, { marginTop: SPACING.sm }]}>
        <DocLink icon="add" label="முன்பணம் சேர்" onPress={onAddPayment} />
      </View>
    ) : null;
  }
  const draft = billing.status === 'Draft';

  return (
    <View style={s.box}>
      <View style={s.head}>
        <Text style={s.invNo}>{draft ? 'முன்பணம் (விலைப்பட்டியல் உறுதிக்குப் பின்)' : billing.invoiceNumber}</Text>
        <Pill status={billing.paymentStatus} label={
          billing.paymentStatus === 'Paid' ? 'செலுத்தப்பட்டது'
            : billing.paymentStatus === 'Partially Paid' ? 'பகுதி செலுத்தம்' : 'நிலுவை'
        } />
      </View>
      <View style={s.row}>
        <Stat label="மொத்தம்" value={money(billing.total)} theme={theme} />
        <Stat label={draft ? 'முன்பணம்' : 'செலுத்தியது'} value={money(billing.paid)} theme={theme} tint="#34D399" />
        <Stat label="மீதம்" value={money(billing.balance)} theme={theme} tint={billing.balance > 0 ? '#F87171' : theme.text} />
      </View>
      {billing.gstAmount > 0 && <Text style={s.gst}>GST {money(billing.gstAmount)} உட்பட</Text>}

      {billing.receipts.length > 0 && (
        <View style={{ marginTop: SPACING.sm, gap: 6 }}>
          {billing.receipts.map(r => (
            <View key={r.id} style={s.receipt}>
              <Ionicons name="receipt-outline" size={15} color={theme.textMuted} />
              <TouchableOpacity
                style={{ flex: 1 }}
                onPress={() => (onEditReceipt ? onEditReceipt(r) : Linking.openURL(r.url))}
                activeOpacity={0.7}
              >
                <Text style={s.rcptTitle}>{money(r.amount)} · {r.mode ?? '-'}</Text>
                <Text style={s.rcptSub} numberOfLines={1}>
                  {r.number} · {formatDate(r.date)}{r.reference ? ` · ${r.reference}` : ''}
                  {r.emailed ? '' : ' · அனுப்ப காத்திருக்கிறது'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => Linking.openURL(r.url)} hitSlop={8} style={s.dl}>
                <Ionicons name="download-outline" size={16} color={ACCENT.primary} />
              </TouchableOpacity>
              {onEditReceipt && (
                <TouchableOpacity onPress={() => onEditReceipt(r)} hitSlop={8}>
                  <Ionicons name="create-outline" size={16} color={theme.textMuted} />
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>
      )}

      <View style={s.links}>
        {billing.invoiceUrl && <DocLink icon="document-text-outline" label="Invoice" url={billing.invoiceUrl} />}
        {onResendInvoice && !draft && (
          <DocLink icon="mail-outline" label="மீண்டும் அனுப்பு" onPress={onResendInvoice} tint="#8B5CF6" />
        )}
        {onAddPayment && billing.balance > 0 && (
          <TouchableOpacity onPress={onAddPayment} activeOpacity={0.7} style={s.addBtn}>
            <Ionicons name="add" size={15} color="#FFFFFF" />
            <Text style={{ ...TYPE.label, color: '#FFFFFF' }}>{draft ? 'முன்பணம் சேர்' : 'ரசீது சேர்'}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const panelStyles = (theme: any) => StyleSheet.create({
  box: { marginTop: SPACING.sm, backgroundColor: theme.surface, borderRadius: RADIUS.md, padding: SPACING.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: SPACING.sm },
  invNo: { ...TYPE.label, color: theme.textSecondary, flex: 1 },
  row: { flexDirection: 'row' },
  gst: { ...TYPE.caption, fontSize: 10, color: theme.textMuted, textAlign: 'center', marginTop: 4 },
  receipt: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: theme.card, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 8,
  },
  dl: { padding: 2 },
  rcptTitle: { ...TYPE.label, color: theme.text },
  rcptSub: { ...TYPE.caption, fontSize: 11, color: theme.textMuted },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: SPACING.sm },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: ACCENT.primary,
  },
});
