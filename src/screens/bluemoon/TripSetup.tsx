import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useToast } from '../../context/ToastContext';
import { ACCENT, SPACING, RADIUS, TYPE } from '../../theme';
import {
  fetchAdminTrips, fetchBlueMoonTrip, createTrip, updateTrip, addPriceLine, updatePriceLine, deletePriceLine, logError,
  type TripInfo, type PriceLine,
} from '../../api';
import { Field, Chips, money, formatDate } from './shared';
import { Sheet, SheetButton } from './sheets';

type AdminTrip = TripInfo & { total: number };
type Template = { id: string; name: string; isDefault: boolean };

// Trip times are entered as IST wall-clock time, whatever the phone's zone.
function toIstInput(iso: string | null) {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600 * 1000);
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

// Admin trip setup: create trips, edit details, open/close booking (Active
// Trip) and maintain each trip's price items.
export default function TripSetup({ theme, onChanged }: { theme: any; onChanged: () => void }) {
  const { showToast } = useToast();
  const [trips, setTrips] = useState<AdminTrip[] | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [error, setError] = useState('');
  const [editTrip, setEditTrip] = useState<AdminTrip | 'new' | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [lines, setLines] = useState<PriceLine[] | null>(null);
  const [editLine, setEditLine] = useState<PriceLine | 'new' | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await fetchAdminTrips();
      setTrips(data.trips);
      setTemplates(data.templates);
    } catch (e: any) {
      setError(e?.response?.status === 403 ? 'Blue Moon நிர்வாகிகளுக்கு மட்டும்' : 'பயணங்களை ஏற்ற முடியவில்லை');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const loadLines = useCallback(async (tripId: string) => {
    setLines(null);
    try {
      const data = await fetchBlueMoonTrip(tripId);
      setLines(data.trip.price.lines);
    } catch (e: any) {
      logError('Trip Lines Load Failed', e?.message || tripId);
      setLines([]);
    }
  }, []);
  useEffect(() => { if (openId) loadLines(openId); }, [openId, loadLines]);

  const refresh = async () => {
    await load();
    if (openId) await loadLines(openId);
    onChanged();
  };

  const toggleActive = async (t: AdminTrip) => {
    setToggling(t.id);
    try {
      const res = await updateTrip(t.id, { isActive: !t.isActive });
      if (res.success) {
        showToast(t.isActive ? 'பதிவு மூடப்பட்டது' : 'பதிவுக்கு திறக்கப்பட்டது', 'success');
        await refresh();
      } else showToast(res.message || 'தோல்வி', 'error');
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'தோல்வி', 'error');
    } finally {
      setToggling(null);
    }
  };

  const s = styles(theme);
  if (error) return <Text style={s.info}>{error}</Text>;
  if (!trips) return <ActivityIndicator color={ACCENT.primary} style={{ marginTop: SPACING.xl }} />;

  return (
    <>
      <TouchableOpacity onPress={() => setEditTrip('new')} activeOpacity={0.8} style={s.newBtn}>
        <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
        <Text style={s.newText}>புதிய பயணம்</Text>
      </TouchableOpacity>

      {trips.map(t => {
        const open = openId === t.id;
        return (
          <View key={t.id} style={s.card}>
            <View style={s.head}>
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{t.name}</Text>
                <Text style={s.meta}>
                  {[t.destination, formatDate(t.date), t.totalSeats ? `${t.totalSeats} இருக்கை` : null, t.total > 0 ? money(t.total) : 'விலை இல்லை']
                    .filter(Boolean).join(' · ')}
                </Text>
              </View>
              <View style={{ alignItems: 'center' }}>
                {toggling === t.id ? <ActivityIndicator color={ACCENT.primary} /> : (
                  <Switch
                    value={t.isActive}
                    onValueChange={() => toggleActive(t)}
                    trackColor={{ true: ACCENT.primary, false: theme.surface }}
                    thumbColor="#FFFFFF"
                  />
                )}
                <Text style={{ ...TYPE.micro, color: t.isActive ? ACCENT.primary : theme.textMuted }}>
                  {t.isActive ? 'திறந்தது' : 'மூடியது'}
                </Text>
              </View>
            </View>

            <View style={s.row}>
              <SmallBtn icon="create-outline" label="விவரம் திருத்து" onPress={() => setEditTrip(t)} />
              <SmallBtn
                icon={open ? 'chevron-up' : 'pricetags-outline'}
                label="விலை உருப்படிகள்"
                onPress={() => setOpenId(open ? null : t.id)}
              />
            </View>

            {open && (
              <View style={s.lines}>
                {!lines ? <ActivityIndicator color={ACCENT.primary} /> : (
                  <>
                    {lines.length === 0 && <Text style={s.meta}>விலை உருப்படிகள் இல்லை</Text>}
                    {lines.map(l => (
                      <TouchableOpacity key={l.id} onPress={() => setEditLine(l)} activeOpacity={0.7} style={s.line}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.lineName}>{l.name}</Text>
                          <Text style={s.meta}>
                            {l.quantity} × {money(l.price)}{l.gstApplicable ? ` + GST ${l.gstPercent}%` : ' · GST இல்லை'}
                          </Text>
                        </View>
                        <Text style={s.lineTotal}>{money(l.total)}</Text>
                        <Ionicons name="create-outline" size={15} color={theme.textMuted} />
                      </TouchableOpacity>
                    ))}
                    <SmallBtn icon="add" label="உருப்படி சேர்" onPress={() => setEditLine('new')} />
                  </>
                )}
              </View>
            )}
          </View>
        );
      })}

      <TripSheet
        trip={editTrip}
        templates={templates}
        theme={theme}
        onClose={() => setEditTrip(null)}
        onSaved={async id => { setEditTrip(null); if (id) setOpenId(id); await refresh(); }}
      />
      <LineSheet
        tripId={openId}
        line={editLine}
        theme={theme}
        onClose={() => setEditLine(null)}
        onSaved={async () => { setEditLine(null); await refresh(); }}
      />
    </>
  );

  function SmallBtn({ icon, label, onPress }: { icon: any; label: string; onPress: () => void }) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={s.small}>
        <Ionicons name={icon} size={14} color={ACCENT.primary} />
        <Text style={{ ...TYPE.label, color: ACCENT.primary }}>{label}</Text>
      </TouchableOpacity>
    );
  }
}

function TripSheet({ trip, templates, theme, onClose, onSaved }: {
  trip: AdminTrip | 'new' | null; templates: Template[]; theme: any;
  onClose: () => void; onSaved: (newId?: string) => void;
}) {
  const { showToast } = useToast();
  const creating = trip === 'new';
  const [f, setF] = useState<Record<string, string>>({});
  const [active, setActive] = useState(false);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!trip) return;
    const t = trip === 'new' ? null : trip;
    setF({
      name: t?.name ?? '',
      nameEnglish: t?.nameEnglish ?? '',
      date: t?.date ?? '',
      destination: t?.destination ?? '',
      venue: t?.venue ?? '',
      departureTime: toIstInput(t?.departureTime ?? null),
      returnTime: toIstInput(t?.returnTime ?? null),
      totalSeats: t?.totalSeats != null ? String(t.totalSeats) : '',
      eventCode: t?.eventCode ?? '',
    });
    setActive(t?.isActive ?? false);
    setTemplateId(t ? t.priceTemplate?.id ?? null : templates.find(x => x.isDefault)?.id ?? null);
  }, [trip, templates]);

  const set = (k: string) => (v: string) => setF(prev => ({ ...prev, [k]: v }));

  const save = async () => {
    if (!f.name?.trim()) return showToast('பயணப் பெயர் தேவை', 'error');
    if (f.date && !/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return showToast('தேதி YYYY-MM-DD வடிவில்', 'error');
    for (const k of ['departureTime', 'returnTime']) {
      if (f[k] && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(f[k])) return showToast('நேரம் YYYY-MM-DD HH:MM வடிவில்', 'error');
    }
    const payload = {
      name: f.name.trim(),
      nameEnglish: f.nameEnglish,
      date: f.date,
      destination: f.destination,
      venue: f.venue,
      departureTime: f.departureTime,
      returnTime: f.returnTime,
      totalSeats: f.totalSeats ? parseInt(f.totalSeats, 10) : null,
      eventCode: f.eventCode,
      isActive: active,
      // Changing the template replaces the trip's price items (Salesforce
      // refuses once invoices exist), so only send it when it changed.
      ...(creating || templateId !== (trip as AdminTrip).priceTemplate?.id ? { priceTemplateId: templateId } : {}),
    };
    setSaving(true);
    try {
      const res = creating ? await createTrip(payload) : await updateTrip((trip as AdminTrip).id, payload);
      if (res.success) {
        showToast(creating ? 'பயணம் உருவாக்கப்பட்டது' : 'சேமிக்கப்பட்டது', 'success');
        onSaved(creating ? res.id : undefined);
      } else showToast(res.message || 'தோல்வி', 'error');
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'தோல்வி', 'error');
    } finally {
      setSaving(false);
    }
  };

  const s = styles(theme);
  return (
    <Sheet visible={!!trip} onClose={onClose} theme={theme}>
      <Text style={s.sheetTitle}>{creating ? 'புதிய பயணம்' : 'பயண விவரம்'}</Text>
      <Field label="பெயர்" icon="bus-outline" placeholder="பயணப் பெயர்" value={f.name} onChange={set('name')} theme={theme} />
      <Field label="பெயர் (English)" icon="text-outline" placeholder="e.g. Munnar Trip" value={f.nameEnglish} onChange={set('nameEnglish')} theme={theme} />
      <Field label="இடம்" icon="location-outline" placeholder="Destination" value={f.destination} onChange={set('destination')} theme={theme} />
      <Field label="புறப்படும் இடம்" icon="flag-outline" placeholder="Venue / pickup point" value={f.venue} onChange={set('venue')} theme={theme} />
      <Field label="பயணத் தேதி" icon="calendar-outline" placeholder="YYYY-MM-DD" value={f.date} onChange={set('date')} theme={theme} maxLength={10} />
      <Field label="புறப்பாடு (IST)" icon="time-outline" placeholder="YYYY-MM-DD HH:MM" value={f.departureTime} onChange={set('departureTime')} theme={theme} maxLength={16} />
      <Field label="திரும்புதல் (IST)" icon="time-outline" placeholder="YYYY-MM-DD HH:MM" value={f.returnTime} onChange={set('returnTime')} theme={theme} maxLength={16} />
      <Field label="இருக்கைகள்" icon="people-outline" placeholder="Total seats" value={f.totalSeats} onChange={set('totalSeats')} theme={theme} keyboardType="number-pad" maxLength={4} />
      <Field label="பயணக் குறியீடு" icon="pricetag-outline" placeholder="Event code" value={f.eventCode} onChange={set('eventCode')} theme={theme} />

      {templates.length > 0 && (
        <View style={{ marginBottom: SPACING.sm }}>
          <Text style={s.label}>விலை வார்ப்புரு {creating ? '(உருப்படிகள் நகலெடுக்கப்படும்)' : '(மாற்றினால் உருப்படிகள் மாற்றப்படும்)'}</Text>
          <Chips
            options={templates.map(t => t.id)}
            value={templateId}
            onChange={id => setTemplateId(id === templateId ? null : id)}
            theme={theme}
            labels={Object.fromEntries(templates.map(t => [t.id, t.name]))}
          />
        </View>
      )}

      <View style={s.activeRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.lineName}>பதிவுக்கு திறந்துள்ளது (Active Trip)</Text>
          <Text style={s.meta}>தளம் மற்றும் செயலியில் காட்டப்படும்</Text>
        </View>
        <Switch value={active} onValueChange={setActive} trackColor={{ true: ACCENT.primary, false: theme.surface }} thumbColor="#FFFFFF" />
      </View>

      <SheetButton label="சேமி" onPress={save} busy={saving} theme={theme} />
    </Sheet>
  );
}

function LineSheet({ tripId, line, theme, onClose, onSaved }: {
  tripId: string | null; line: PriceLine | 'new' | null; theme: any; onClose: () => void; onSaved: () => void;
}) {
  const { showToast } = useToast();
  const creating = line === 'new';
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [qty, setQty] = useState('1');
  const [gst, setGst] = useState(false);
  const [pct, setPct] = useState('');
  const [order, setOrder] = useState('');
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    if (!line) return;
    const l = line === 'new' ? null : line;
    setName(l?.name ?? '');
    setPrice(l ? String(l.price) : '');
    setQty(l ? String(l.quantity) : '1');
    setGst(l?.gstApplicable ?? false);
    setPct(l?.gstApplicable ? String(l.gstPercent) : '');
    setOrder(l?.order != null ? String(l.order) : '');
    setDesc(l?.description ?? '');
  }, [line]);

  const save = async () => {
    if (!tripId || !line) return;
    if (!name.trim()) return showToast('உருப்படி பெயர் தேவை', 'error');
    const p = Number(price), q = Number(qty), g = Number(pct);
    if (!Number.isFinite(p) || p < 0) return showToast('சரியான விலையை உள்ளிடவும்', 'error');
    if (!Number.isFinite(q) || q <= 0) return showToast('சரியான எண்ணிக்கையை உள்ளிடவும்', 'error');
    if (gst && (!Number.isFinite(g) || g < 0 || g > 100)) return showToast('GST % 0–100', 'error');

    const payload = {
      name: name.trim(), price: p, quantity: q, gstApplicable: gst, gstPercent: gst ? g : null,
      order: order ? parseInt(order, 10) : null, description: desc.trim() || undefined,
    };
    setBusy('save');
    try {
      const res = creating ? await addPriceLine(tripId, payload) : await updatePriceLine((line as PriceLine).id, payload);
      if (res.success) { showToast('சேமிக்கப்பட்டது', 'success'); onSaved(); }
      else showToast(res.message || 'தோல்வி', 'error');
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'தோல்வி', 'error');
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (creating || !line) return;
    setBusy('delete');
    try {
      const res = await deletePriceLine((line as PriceLine).id);
      if (res.success) { showToast('நீக்கப்பட்டது', 'success'); onSaved(); }
      else showToast(res.message || 'தோல்வி', 'error');
    } catch (e: any) {
      showToast(e?.response?.data?.message || 'தோல்வி', 'error');
    } finally {
      setBusy(null);
      setConfirmDelete(false);
    }
  };

  const preview = (() => {
    const p = Number(price) || 0, q = Number(qty) || 0, g = gst ? Number(pct) || 0 : 0;
    const sub = p * q;
    return sub + Math.round(sub * g) / 100;
  })();

  const s = styles(theme);
  return (
    <Sheet visible={!!line} onClose={onClose} theme={theme}>
      <Text style={s.sheetTitle}>{creating ? 'விலை உருப்படி சேர்' : 'விலை உருப்படி'}</Text>
      <Text style={s.meta}>ஏற்கனவே அனுப்பிய விலைப்பட்டியல்கள் மாறாது</Text>
      <View style={{ height: SPACING.sm }} />
      <Field label="உருப்படி" icon="pricetag-outline" placeholder="e.g. Bus fare" value={name} onChange={setName} theme={theme} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 2 }}>
          <Field label="விலை (₹)" icon="cash-outline" placeholder="0" value={price} onChange={setPrice} theme={theme} keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="எண்ணிக்கை" icon="layers-outline" placeholder="1" value={qty} onChange={setQty} theme={theme} keyboardType="decimal-pad" />
        </View>
      </View>
      <View style={s.activeRow}>
        <Text style={[s.lineName, { flex: 1 }]}>GST பொருந்தும்</Text>
        <Switch value={gst} onValueChange={setGst} trackColor={{ true: ACCENT.primary, false: theme.surface }} thumbColor="#FFFFFF" />
      </View>
      {gst && <Field label="GST %" icon="calculator-outline" placeholder="5, 12, 18…" value={pct} onChange={setPct} theme={theme} keyboardType="decimal-pad" maxLength={5} />}
      <Field label="வரிசை எண் (விருப்பம்)" icon="list-outline" placeholder="1" value={order} onChange={setOrder} theme={theme} keyboardType="number-pad" maxLength={3} />
      <Field label="விளக்கம் (விருப்பம்)" icon="document-text-outline" placeholder="Description" value={desc} onChange={setDesc} theme={theme} />
      <Text style={[s.lineName, { textAlign: 'right' }]}>மொத்தம் {money(preview)}</Text>

      <SheetButton label="சேமி" onPress={save} busy={busy === 'save'} theme={theme} />
      {!creating && (
        <SheetButton
          label={confirmDelete ? 'உறுதியாக நீக்கு' : 'உருப்படியை நீக்கு'}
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
  card: {
    backgroundColor: theme.card, borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border, padding: SPACING.md,
  },
  newBtn: {
    flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center',
    backgroundColor: ACCENT.primary, borderRadius: RADIUS.md, paddingVertical: 13,
  },
  newText: { ...TYPE.bodyStrong, color: '#FFFFFF' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  name: { ...TYPE.bodyStrong, color: theme.text },
  meta: { ...TYPE.caption, color: theme.textMuted, marginTop: 2 },
  label: { ...TYPE.caption, fontSize: 11, color: theme.textMuted, marginBottom: 6, marginLeft: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: SPACING.sm },
  small: {
    flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start',
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: ACCENT.tintStrong,
  },
  lines: { marginTop: SPACING.sm, gap: 6 },
  line: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: theme.surface, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 10,
  },
  lineName: { ...TYPE.label, color: theme.text },
  lineTotal: { ...TYPE.bodyStrong, fontSize: 14, color: theme.text },
  sheetTitle: { ...TYPE.heading, color: theme.text, marginBottom: SPACING.xs },
  activeRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: theme.surface,
    borderRadius: RADIUS.md, padding: SPACING.sm, marginBottom: SPACING.sm,
  },
  info: { ...TYPE.label, color: theme.textSecondary, textAlign: 'center', padding: SPACING.xl },
});
