import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';

// Гостевая страница голосования за лучший костюм (/costume/:id).
// Без регистрации: в браузере хранится случайный токен, сервер принимает
// один голос на токен (cast_costume_vote, unique contest+token).

const TOKEN_KEY = 'costume_voter_token';
const votedKey = id => `costume_voted_${id}`;

function voterToken() {
  try {
    let t = localStorage.getItem(TOKEN_KEY);
    if (!t) {
      t = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`) + '-' + Math.random().toString(36).slice(2, 8);
      localStorage.setItem(TOKEN_KEY, t);
    }
    return t;
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  }
}

const page = { maxWidth: 640, margin: '0 auto', padding: '120px 16px 140px', color: '#f2f0ec' };
const muted = { color: '#a3a19c' };

export default function CostumeVotePage() {
  const { id: paramId } = useParams();
  const [id, setId] = useState(paramId || null);
  const [contest, setContest] = useState(null);
  const [people, setPeople] = useState([]);
  const [results, setResults] = useState([]);
  const [picked, setPicked] = useState(null);
  const [state, setState] = useState('loading'); // loading | vote | sending | done | already | closed | error
  const [err, setErr] = useState('');

  useEffect(() => {
    document.title = 'Голосование — лучший костюм';
    (async () => {
      // /costume без номера — текущее голосование: открытое, иначе последнее закрытое.
      let c = null;
      if (paramId) {
        ({ data: c } = await supabase.from('costume_contests').select('id,title,status').eq('id', paramId).maybeSingle());
      } else {
        const { data: list } = await supabase.from('costume_contests').select('id,title,status,created_at')
          .in('status', ['open', 'closed']).order('created_at', { ascending: false }).limit(10);
        c = (list || []).find(x => x.status === 'open') || (list || [])[0] || null;
      }
      if (!c) {
        setState('error');
        setErr(paramId ? 'Голосование не найдено' : 'Голосование скоро начнётся — откройте эту страницу чуть позже.');
        return;
      }
      const id = c.id;
      setId(id);
      setContest(c);
      const { data: p } = await supabase.from('costume_participants').select('id,name,photo_url').eq('contest_id', id).order('sort_order').order('created_at');
      setPeople(p || []);
      if (c.status === 'closed') {
        const { data: r } = await supabase.rpc('costume_results', { p_contest: id });
        setResults(r || []);
        setState('closed');
        return;
      }
      if (c.status !== 'open') { setState('error'); setErr('Голосование ещё не началось'); return; }
      let voted = null;
      try { voted = localStorage.getItem(votedKey(id)); } catch { /* приватный режим */ }
      setState(voted ? 'already' : 'vote');
    })();
  }, [paramId]);

  const vote = async () => {
    if (!picked) return;
    setState('sending');
    const { data, error } = await supabase.rpc('cast_costume_vote', { p_contest: id, p_participant: picked, p_token: voterToken() });
    if (error) { setState('vote'); setErr('Не удалось отправить голос. Попробуйте ещё раз.'); return; }
    if (data === 'ok' || data === 'already_voted') {
      try { localStorage.setItem(votedKey(id), picked); } catch { /* ignore */ }
      setState(data === 'ok' ? 'done' : 'already');
    } else if (data === 'closed') {
      setState('error'); setErr('Голосование уже закрыто');
    } else {
      setState('vote'); setErr('Не удалось отправить голос. Обновите страницу.');
    }
  };

  if (state === 'loading') return <main style={page}><p style={muted}>Загрузка…</p></main>;
  if (state === 'error') return <main style={page}><h1 style={{ fontWeight: 500 }}>{contest?.title || 'Голосование'}</h1><p style={muted}>{err}</p></main>;

  if (state === 'done' || state === 'already') {
    return (
      <main style={{ ...page, textAlign: 'center' }}>
        <h1 style={{ fontWeight: 500, fontSize: 30 }}>{state === 'done' ? 'Спасибо, голос учтён' : 'Вы уже проголосовали'}</h1>
        <p style={muted}>Результаты объявит организатор после закрытия голосования.</p>
      </main>
    );
  }

  if (state === 'closed') {
    const winner = results[0];
    return (
      <main style={page}>
        <h1 style={{ fontWeight: 500, fontSize: 30, marginBottom: 6 }}>{contest.title}</h1>
        <p style={muted}>Голосование закрыто</p>
        {winner && Number(winner.votes) > 0 && (
          <div style={{ textAlign: 'center', margin: '24px 0' }}>
            {winner.photo_url && <img src={winner.photo_url} alt="" style={{ width: 200, height: 200, objectFit: 'cover', borderRadius: 20 }} />}
            <div style={{ color: '#c9b38a', marginTop: 12, letterSpacing: 1 }}>ПОБЕДИТЕЛЬ</div>
            <div style={{ fontSize: 24 }}>{winner.name}</div>
          </div>
        )}
        {results.map((r, i) => (
          <div key={r.participant_id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid rgba(242,240,236,0.08)' }}>
            <span>{i + 1}. {r.name}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{r.votes}</span>
          </div>
        ))}
      </main>
    );
  }

  return (
    <main style={page}>
      <h1 style={{ fontWeight: 500, fontSize: 30, margin: '0 0 6px' }}>{contest.title}</h1>
      <p style={{ ...muted, margin: '0 0 20px' }}>Выберите участника и нажмите «Проголосовать». Один голос с телефона.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        {people.map(p => {
          const on = picked === p.id;
          return (
            <button key={p.id} type="button" onClick={() => { setPicked(p.id); setErr(''); }}
              style={{
                padding: 0, borderRadius: 16, overflow: 'hidden', cursor: 'pointer', textAlign: 'left',
                background: '#171718', color: '#f2f0ec',
                border: on ? '2px solid #c9b38a' : '2px solid rgba(242,240,236,0.08)',
              }}>
              {p.photo_url
                ? <img src={p.photo_url} alt={p.name} style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', display: 'block' }} />
                : <div style={{ width: '100%', aspectRatio: '1 / 1', background: '#262627' }} />}
              <div style={{ padding: '10px 12px', fontSize: 15 }}>{p.name}</div>
            </button>
          );
        })}
      </div>
      {err && <p style={{ color: '#e5866f', marginTop: 16 }}>{err}</p>}
      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, padding: '12px 16px 20px', background: 'linear-gradient(transparent, #050505 35%)' }}>
        <button type="button" disabled={!picked || state === 'sending'} onClick={vote}
          style={{
            display: 'block', width: '100%', maxWidth: 608, margin: '0 auto', height: 54, borderRadius: 27, border: 'none',
            fontSize: 17, fontWeight: 500, cursor: picked ? 'pointer' : 'default',
            background: picked ? '#f2f0ec' : '#262627', color: picked ? '#0e0e0f' : '#8e8c88',
          }}>
          {state === 'sending' ? 'Отправляем…' : 'Проголосовать'}
        </button>
      </div>
    </main>
  );
}
