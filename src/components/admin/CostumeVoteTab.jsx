import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { supabase } from '../../lib/supabase';
import { Plus, Shirt, Trash2, Download, Copy, Play, Square, RefreshCw, Pencil } from 'lucide-react';
import { Modal, Field, Empty, Ico } from './ui';
import { showToast } from './helpers';
import { warmImage } from '../../lib/warmImage';

// Голосование за лучший костюм (ТЗ): гость сканирует QR → /costume/<id>,
// выбирает участника, 1 голос с браузера. Таблицы costume_* и RPC
// cast_costume_vote / costume_results — миграция costume_vote.

const STATUS = { draft: 'Черновик', open: 'Идёт голосование', closed: 'Закрыто' };
// Один QR на все конкурсы: /costume показывает текущее голосование.
const voteUrl = () => `${window.location.origin}/costume`;

async function uploadPhoto(file) {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const path = `costume/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('media').upload(path, file, { upsert: true });
  if (error) throw error;
  const url = supabase.storage.from('media').getPublicUrl(path).data.publicUrl;
  warmImage(url);
  return url;
}

export const CostumeVoteTab = () => {
  const [contests, setContests] = useState([]);
  const [current, setCurrent] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [results, setResults] = useState([]);
  const [qr, setQr] = useState(null);
  const [modal, setModal] = useState(null); // 'contest' | 'participant'
  const [form, setForm] = useState({});
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadContests = useCallback(async () => {
    const { data, error } = await supabase.from('costume_contests').select('*').order('created_at', { ascending: false });
    if (error) return showToast('Ошибка: ' + error.message, 'err');
    setContests(data || []);
    setCurrent(c => (c ? (data || []).find(x => x.id === c.id) || null : (data || [])[0] || null));
  }, []);

  const loadCurrent = useCallback(async c => {
    if (!c) { setParticipants([]); setResults([]); setQr(null); return; }
    const [{ data: p }, { data: r }] = await Promise.all([
      supabase.from('costume_participants').select('*').eq('contest_id', c.id).order('sort_order').order('created_at'),
      supabase.rpc('costume_results', { p_contest: c.id }),
    ]);
    setParticipants(p || []);
    setResults(r || []);
    setQr(await QRCode.toDataURL(voteUrl(c.id), { width: 640, margin: 2 }));
  }, []);

  useEffect(() => { loadContests(); }, [loadContests]);
  useEffect(() => { loadCurrent(current); }, [current, loadCurrent]);

  const setStatus = async status => {
    if (status === 'closed' && !confirm('Закрыть голосование? Гости больше не смогут голосовать.')) return;
    const { error } = await supabase.from('costume_contests')
      .update({ status, closed_at: status === 'closed' ? new Date().toISOString() : null }).eq('id', current.id);
    if (error) return showToast('Ошибка: ' + error.message, 'err');
    showToast(status === 'open' ? 'Голосование открыто' : status === 'closed' ? 'Голосование закрыто' : 'Сохранено');
    loadContests();
  };

  const save = async () => {
    setSaving(true);
    try {
      if (modal === 'contest') {
        const { data, error } = await supabase.from('costume_contests')
          .insert({ title: form.title?.trim() || 'Лучший костюм' }).select().single();
        if (error) throw error;
        setCurrent(data);
      } else {
        if (!form.name?.trim()) throw new Error('Введите имя участника');
        const photo_url = file ? await uploadPhoto(file) : (form.photo_url || null);
        // form.id — редактирование: имя и фото меняются, голоса остаются.
        const { error } = form.id
          ? await supabase.from('costume_participants')
              .update({ name: form.name.trim(), photo_url }).eq('id', form.id)
          : await supabase.from('costume_participants').insert({
              contest_id: current.id, name: form.name.trim(), photo_url, sort_order: participants.length + 1,
            });
        if (error) throw error;
        loadCurrent(current);
      }
      setModal(null); setForm({}); setFile(null);
      loadContests();
    } catch (e) { showToast('Ошибка: ' + e.message, 'err'); }
    setSaving(false);
  };

  const removeParticipant = async p => {
    if (!confirm(`Удалить участника «${p.name}»? Его голоса тоже удалятся.`)) return;
    const { error } = await supabase.from('costume_participants').delete().eq('id', p.id);
    if (error) return showToast('Ошибка: ' + error.message, 'err');
    loadCurrent(current);
  };

  const total = results.reduce((s, r) => s + Number(r.votes || 0), 0);
  const max = Math.max(1, ...results.map(r => Number(r.votes || 0)));
  const voteCount = id => Number(results.find(r => r.participant_id === id)?.votes || 0);

  return (
    <div>
      <div className="section-head">
        <div>
          <div className="section-title">Лучший костюм</div>
          <div className="section-sub">Гости сканируют QR и голосуют с телефона: один голос с браузера, без регистрации.</div>
        </div>
        <button className="btn btn-gold" onClick={() => { setForm({ title: 'Лучший костюм' }); setModal('contest'); }}>
          <Ico i={Plus} /> Новое голосование
        </button>
      </div>

      {contests.length === 0 ? <Empty icon={Shirt} text="Голосований пока нет" /> : (
        <>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
            {contests.map(c => (
              <button key={c.id} className="btn btn-outline" onClick={() => setCurrent(c)}
                style={current?.id === c.id ? { borderColor: '#c9b38a', color: '#f2f0ec' } : { opacity: 0.7 }}>
                {c.title} · {STATUS[c.status]}
              </button>
            ))}
          </div>

          {current && (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 300px', gap: 24, alignItems: 'start' }}>
              <div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
                  <strong style={{ marginRight: 8 }}>{STATUS[current.status]}</strong>
                  {current.status !== 'open' && (
                    <button className="btn btn-gold" disabled={!participants.length} onClick={() => setStatus('open')}>
                      <Ico i={Play} /> {current.status === 'closed' ? 'Открыть снова' : 'Открыть голосование'}
                    </button>
                  )}
                  {current.status === 'open' && (
                    <button className="btn btn-outline" onClick={() => setStatus('closed')}><Ico i={Square} /> Закрыть голосование</button>
                  )}
                  <button className="btn btn-outline" onClick={() => loadCurrent(current)}><Ico i={RefreshCw} /> Обновить</button>
                  <button className="btn btn-outline" onClick={() => { setForm({}); setFile(null); setModal('participant'); }}>
                    <Ico i={Plus} /> Участник
                  </button>
                </div>

                {current.status === 'draft' && !participants.length && (
                  <div className="hint" style={{ marginBottom: 10 }}>Добавьте участников, затем откройте голосование.</div>
                )}
                {participants.length > 0 && <div className="hint" style={{ marginBottom: 10 }}>Голосов: {total}</div>}
                {participants.length === 0 ? <Empty icon={Shirt} text="Добавьте участников с фото" /> : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {[...participants].sort((a, b) => voteCount(b.id) - voteCount(a.id)).map((p, i) => {
                      const v = voteCount(p.id);
                      return (
                        <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 10, borderRadius: 12, background: 'rgba(255,255,255,0.04)' }}>
                          <div style={{ width: 20, color: '#8e8c88', textAlign: 'right' }}>{i + 1}</div>
                          {p.photo_url
                            ? <img src={p.photo_url} alt="" style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover' }} />
                            : <div style={{ width: 48, height: 48, borderRadius: 10, background: 'rgba(255,255,255,0.08)' }} />}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 500 }}>{p.name}{i === 0 && v > 0 && current.status === 'closed' ? ' — победитель' : ''}</div>
                            <div style={{ height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.08)', marginTop: 6 }}>
                              <div style={{ height: 6, borderRadius: 3, width: `${(v / max) * 100}%`, background: '#c9b38a' }} />
                            </div>
                          </div>
                          <div style={{ width: 40, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{v}</div>
                          <button className="btn btn-outline" title="Изменить имя или фото"
                            onClick={() => { setForm({ id: p.id, name: p.name, photo_url: p.photo_url }); setFile(null); setModal('participant'); }}>
                            <Ico i={Pencil} />
                          </button>
                          <button className="btn btn-outline" title="Удалить" onClick={() => removeParticipant(p)}><Ico i={Trash2} /></button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div style={{ textAlign: 'center' }}>
                {qr && <img src={qr} alt="QR для голосования" style={{ width: '100%', borderRadius: 12, background: '#fff' }} />}
                <div className="hint" style={{ wordBreak: 'break-all', margin: '8px 0' }}>{voteUrl(current.id)}</div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button className="btn btn-outline" onClick={() => { navigator.clipboard.writeText(voteUrl(current.id)); showToast('Ссылка скопирована'); }}>
                    <Ico i={Copy} /> Ссылка
                  </button>
                  {qr && <a className="btn btn-outline" href={qr} download="qr-kostyum.png"><Ico i={Download} /> QR</a>}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {modal === 'contest' && (
        <Modal title="Новое голосование" onClose={() => setModal(null)} onSave={save} saving={saving} saveLabel="Создать">
          <Field label="Название"><input type="text" value={form.title || ''} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></Field>
        </Modal>
      )}
      {modal === 'participant' && (
        <Modal title={form.id ? 'Изменить участника' : 'Участник'} onClose={() => setModal(null)} onSave={save} saving={saving} saveLabel={form.id ? 'Сохранить' : 'Добавить'}>
          <Field label="Имя *"><input type="text" value={form.name || ''} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Айгерим и Арман" /></Field>
          {form.id && form.photo_url && !file && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <img src={form.photo_url} alt="" style={{ width: 64, height: 64, borderRadius: 10, objectFit: 'cover' }} />
              <span className="hint">Текущее фото. Выберите файл ниже, чтобы заменить.</span>
            </div>
          )}
          <Field label={form.id ? 'Новое фото' : 'Фото в костюме'}><input type="file" accept="image/*" onChange={e => setFile(e.target.files[0] || null)} /></Field>
        </Modal>
      )}
    </div>
  );
};
