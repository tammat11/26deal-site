import React, { useEffect, useState } from 'react';
import { img } from '../lib/img';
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
        setErr(paramId ? 'Голосование не найдено' : 'Голосование скоро начнётся. Откройте эту страницу чуть позже');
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

  const winner = results[0];
  const pickedName = people.find(p => p.id === picked)?.name;

  return (
    <main className="cv-page">
      <style>{CSS}</style>
      <div className="cv-bg" aria-hidden="true" />
      <header className="cv-head">
        <div className="cv-eyebrow">26 Business Club · голосование</div>
        <h1 className="cv-title">{contest?.title || 'Лучший костюм'}</h1>
        <div className="cv-rule" />
      </header>

      {state === 'loading' && <div className="cv-card cv-center"><div className="cv-spinner" /></div>}

      {state === 'error' && (
        <div className="cv-card cv-center">
          <div className="cv-icon">✦</div>
          <p className="cv-lead">{err}</p>
        </div>
      )}

      {(state === 'done' || state === 'already') && (
        <div className="cv-card cv-center">
          <div className="cv-check">✓</div>
          <p className="cv-lead">{state === 'done' ? 'Спасибо, ваш голос учтён' : 'Вы уже проголосовали'}</p>
          <p className="cv-sub">Победителя объявят после закрытия голосования</p>
        </div>
      )}

      {state === 'closed' && (
        <>
          {winner && Number(winner.votes) > 0 && (
            <div className="cv-card cv-center cv-winner">
              <div className="cv-eyebrow cv-gold">Победитель</div>
              {winner.photo_url && <img src={img(winner.photo_url, 600, 75)} alt={winner.name} className="cv-winner-photo" />}
              <div className="cv-winner-name">{winner.name}</div>
              <div className="cv-sub">{winner.votes} {plural(Number(winner.votes))}</div>
            </div>
          )}
          <div className="cv-card">
            {results.map((r, i) => {
              const max = Math.max(1, Number(results[0]?.votes || 0));
              return (
                <div key={r.participant_id} className="cv-row">
                  <span className="cv-rank">{i + 1}</span>
                  <div className="cv-row-main">
                    <div className="cv-row-top"><span>{r.name}</span><span className="cv-num">{r.votes}</span></div>
                    <div className="cv-bar"><div style={{ width: `${(Number(r.votes) / max) * 100}%` }} /></div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {(state === 'vote' || state === 'sending') && (
        <>
          <p className="cv-hint">Выберите участника и нажмите «Проголосовать». Один голос с телефона</p>
          <div className="cv-grid">
            {people.map(p => {
              const on = picked === p.id;
              return (
                <button key={p.id} type="button" className={`cv-tile${on ? ' on' : ''}`} onClick={() => { setPicked(p.id); setErr(''); }}>
                  <div className="cv-photo">
                    {p.photo_url ? <img src={img(p.photo_url, 600, 75)} alt={p.name} decoding="async" /> : <span>{(p.name || '?').slice(0, 1)}</span>}
                    {on && <div className="cv-badge">✓</div>}
                  </div>
                  <div className="cv-name">{p.name}</div>
                </button>
              );
            })}
          </div>
          {err && <p className="cv-err">{err}</p>}
          <div className="cv-dock">
            <button type="button" className="cv-btn" disabled={!picked || state === 'sending'} onClick={vote}>
              {state === 'sending' ? 'Отправляем…' : picked ? `Проголосовать за ${pickedName}` : 'Выберите участника'}
            </button>
          </div>
        </>
      )}
    </main>
  );
}

function plural(n) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'голос';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'голоса';
  return 'голосов';
}

const CSS = `
.cv-page{position:relative;max-width:680px;margin:0 auto;padding:150px 16px 150px;color:#f2f0ec;min-height:100vh}
.cv-page>*:not(.cv-bg):not(.cv-dock){position:relative;z-index:1}
.cv-bg{position:absolute;top:0;bottom:0;left:50%;width:100vw;transform:translateX(-50%);z-index:0;pointer-events:none;-webkit-mask-image:linear-gradient(#000 80%,transparent);mask-image:linear-gradient(#000 80%,transparent);background:radial-gradient(60% 45% at 50% 22%,rgba(201,179,138,.16),rgba(201,179,138,0) 70%),radial-gradient(120% 90% at 50% 40%,rgba(5,5,5,.35),rgba(5,5,5,.88) 75%),rgba(5,5,5,.45)}
.cv-head{text-align:center;margin-bottom:28px}
.cv-logo{width:56px;height:auto;opacity:.9;margin:0 auto 18px;display:block}
.cv-eyebrow{font-size:12px;letter-spacing:.22em;color:#a3a19c}
.cv-gold{color:#c9b38a}
.cv-title{font-size:clamp(32px,7vw,48px);line-height:1.1;margin:12px 0 0;font-weight:400}
.cv-rule{width:56px;height:1px;background:linear-gradient(90deg,transparent,#c9b38a,transparent);margin:22px auto 0}
.cv-card{background:linear-gradient(180deg,rgba(242,240,236,.06),rgba(242,240,236,.02));backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border:1px solid rgba(201,179,138,.22);box-shadow:0 30px 80px rgba(0,0,0,.45);border-radius:24px;padding:28px 22px;margin-bottom:16px}
.cv-center{text-align:center;padding:44px 24px}
.cv-icon{font-size:28px;color:#c9b38a;margin-bottom:14px}
.cv-check{width:56px;height:56px;border-radius:50%;border:1px solid #c9b38a;color:#c9b38a;display:flex;align-items:center;justify-content:center;font-size:24px;margin:0 auto 18px}
.cv-lead{font-size:20px;line-height:1.4;margin:0}
.cv-sub{color:#a3a19c;font-size:13px;letter-spacing:.06em;margin:10px 0 0}
.cv-hint{text-align:center;color:#a3a19c;font-size:13px;letter-spacing:.06em;line-height:1.6;margin:0 0 22px}
.cv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
@media(min-width:620px){.cv-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.cv-tile{all:unset;cursor:pointer;display:block;border-radius:20px;padding:8px;background:rgba(12,12,13,.5);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid rgba(242,240,236,.1);transition:transform .15s ease,border-color .15s ease}
.cv-tile:active{transform:scale(.98)}
.cv-tile.on{border-color:#c9b38a;box-shadow:0 0 0 1px #c9b38a inset}
.cv-photo{position:relative;aspect-ratio:3/4;border-radius:14px;overflow:hidden;background:#1c1c1d;display:flex;align-items:center;justify-content:center}
.cv-photo img{width:100%;height:100%;object-fit:cover;display:block}
.cv-photo span{font-size:40px;color:#6f6d69}
.cv-badge{position:absolute;top:8px;right:8px;width:28px;height:28px;border-radius:50%;background:#c9b38a;color:#0e0e0f;display:flex;align-items:center;justify-content:center;font-size:15px}
.cv-name{text-align:center;font-size:14px;line-height:1.35;padding:12px 4px 6px}
.cv-err{color:#e5866f;text-align:center;margin-top:18px}
.cv-dock{position:fixed;left:0;right:0;bottom:0;padding:24px 16px calc(16px + env(safe-area-inset-bottom));background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.75));z-index:50;pointer-events:none}
.cv-dock .cv-btn{pointer-events:auto}
.cv-btn{display:block;width:100%;max-width:520px;margin:0 auto;height:56px;border-radius:28px;border:1px solid rgba(242,240,236,.2);font-family:inherit;font-size:15px;letter-spacing:.08em;cursor:pointer;background:#f2f0ec;color:#0e0e0f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 20px}
.cv-btn:disabled{background:rgba(30,30,31,.7);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:#8e8c88;cursor:default}
.cv-winner-photo{width:min(240px,70%);aspect-ratio:3/4;object-fit:cover;border-radius:18px;margin:18px auto 0;display:block;border:1px solid rgba(201,179,138,.5)}
.cv-winner-name{font-size:28px;margin-top:16px}
.cv-row{display:flex;gap:14px;align-items:center;padding:12px 0;border-bottom:1px solid rgba(242,240,236,.08)}
.cv-row:last-child{border-bottom:none}
.cv-rank{width:22px;color:#8e8c88;text-align:right}
.cv-row-main{flex:1;min-width:0}
.cv-row-top{display:flex;justify-content:space-between;gap:12px;font-size:15px}
.cv-num{font-variant-numeric:tabular-nums;color:#c9b38a}
.cv-bar{height:4px;border-radius:2px;background:rgba(242,240,236,.08);margin-top:8px;overflow:hidden}
.cv-bar div{height:4px;background:#c9b38a;border-radius:2px}
.cv-spinner{width:28px;height:28px;border-radius:50%;border:2px solid rgba(242,240,236,.15);border-top-color:#c9b38a;margin:0 auto;animation:cvspin 1s linear infinite}
@keyframes cvspin{to{transform:rotate(360deg)}}
`;
