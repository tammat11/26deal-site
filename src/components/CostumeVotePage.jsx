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
  const [myChoice, setMyChoice] = useState(null);
  // Интро-заставка: ~2.6 с, по тапу пропускается; без анимаций при reduced motion.
  const [intro, setIntro] = useState(() => {
    try { return !window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; }
  });
  const [introOut, setIntroOut] = useState(false);
  useEffect(() => {
    if (!intro) return undefined;
    // Заставка ждёт гостя: уходит только по нажатию. Пока она открыта — без прокрутки.
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [intro]);
  const skipIntro = () => { setIntroOut(true); setTimeout(() => setIntro(false), 1100); };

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
      if (voted) setMyChoice(voted);
      setState(voted ? 'already' : 'vote');
    })();
  }, [paramId]);

  const vote = async () => {
    if (!picked || state === 'sending') return;
    // Оптимистично: благодарим сразу, голос уходит в фоне (~0.2 с).
    const choice = picked;
    setMyChoice(choice);
    try { localStorage.setItem(votedKey(id), choice); } catch { /* приватный режим */ }
    setState('done');
    const { data, error } = await supabase.rpc('cast_costume_vote', { p_contest: id, p_participant: choice, p_token: voterToken() });
    if (!error && (data === 'ok' || data === 'already_voted')) {
      if (data === 'already_voted') setState('already');
      return;
    }
    try { localStorage.removeItem(votedKey(id)); } catch { /* ignore */ }
    if (data === 'closed') { setState('error'); setErr('Голосование уже закрыто'); return; }
    setState('vote');
    setErr('Голос не отправился — проверьте интернет и нажмите ещё раз.');
  };


  const winner = results[0];
  const pickedName = people.find(p => p.id === picked)?.name;

  return (
    <main className="cv-page">
      <style>{CSS}</style>
      <div className="cv-bg" aria-hidden="true" />
      {intro && (
        <div className={`cv-intro${introOut ? ' out' : ''}`} role="presentation">
          <div className="cv-curtain left" />
          <div className="cv-curtain right" />
          <div className="cv-intro-glow" />
          <div className="cv-intro-stage">
            <div className="cv-frame" aria-hidden="true">
              <i className="t" /><i className="r" /><i className="b" /><i className="l" />
            </div>
            <div className="cv-frame inner" aria-hidden="true">
              <i className="t" /><i className="r" /><i className="b" /><i className="l" />
            </div>
            <span className="cv-corner tl" /><span className="cv-corner tr" /><span className="cv-corner bl" /><span className="cv-corner br" />
            <img src="/logo_26_business_club_silver_invert.webp" alt="" className="cv-intro-logo" />
            <div className="cv-intro-eyebrow">Номинация</div>
            <div className="cv-intro-title">{contest?.title || 'Лучший костюм'}</div>
            <div className="cv-intro-rule" />
            <div className="cv-intro-sub">26 Business Club · голосование гостей</div>
            {people.length > 0 && (
              <div className="cv-intro-count">
                <span className="n">{people.length}</span>
                <span className="l">{participantsWord(people.length)} в номинации</span>
              </div>
            )}
          </div>
          <button type="button" className="cv-intro-go" onClick={e => { e.stopPropagation(); skipIntro(); }}>
            Перейти к голосованию
          </button>
        </div>
      )}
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

      {(state === 'done' || state === 'already') && (() => {
        const chosen = people.find(p => p.id === myChoice);
        return (
          <div className="cv-outro" role="status">
            <div className="cv-outro-glow" />
            {Array.from({ length: 18 }).map((_, i) => (
              <span key={i} className="cv-spark" style={{ left: `${8 + ((i * 53) % 84)}%`, animationDelay: `${0.9 + (i % 6) * 0.35}s`, animationDuration: `${3.2 + (i % 5) * 0.5}s` }} />
            ))}
            <div className="cv-outro-inner">
              <div className="cv-seal">
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <circle cx="60" cy="60" r="56" className="ring" />
                  <circle cx="60" cy="60" r="50" className="ring2" />
                </svg>
                <div className="cv-seal-photo">
                  {chosen?.photo_url ? <img src={img(chosen.photo_url, 400, 78)} alt="" /> : <span>✦</span>}
                </div>
                <div className="cv-seal-check">✓</div>
              </div>
              <div className="cv-outro-eyebrow">{state === 'done' ? 'Голос принят' : 'Вы уже голосовали'}</div>
              <div className="cv-outro-title">Спасибо за ваш голос</div>
              {chosen && <div className="cv-outro-choice">Ваш выбор · <b>{chosen.name}</b></div>}
              <div className="cv-intro-rule" style={{ animationDelay: '1.6s' }} />
              <div className="cv-outro-sub">Победителя объявят после закрытия голосования</div>
              <a href="/" className="cv-outro-link">На сайт клуба</a>
            </div>
          </div>
        );
      })()}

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
          <div className={`cv-grid${intro ? '' : ' go'}`}>
            {people.map((p, i) => {
              const on = picked === p.id;
              return (
                <button key={p.id} type="button" className={`cv-tile${on ? ' on' : ''}`} style={{ animationDelay: `${0.15 + i * 0.08}s` }} onClick={() => { setPicked(p.id); setErr(''); }}>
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

function participantsWord(n) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'участник';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'участника';
  return 'участников';
}

function plural(n) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'голос';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'голоса';
  return 'голосов';
}

const CSS = `
.cv-page{position:relative;max-width:680px;margin:0 auto;padding:150px 16px 40px;color:#f2f0ec;min-height:100vh}
.cv-page>*:not(.cv-bg):not(.cv-dock):not(.cv-intro):not(.cv-outro){position:relative;z-index:1}
.cv-bg{position:absolute;top:0;bottom:-2px;left:50%;width:100vw;transform:translateX(-50%);z-index:0;pointer-events:none;background:radial-gradient(60% 45% at 50% 22%,rgba(201,179,138,.16),rgba(201,179,138,0) 70%),radial-gradient(120% 90% at 50% 40%,rgba(5,5,5,.35),rgba(5,5,5,.88) 75%),rgba(5,5,5,.45)}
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
.cv-dock{position:sticky;bottom:0;margin:24px -16px 0;padding:24px 16px calc(16px + env(safe-area-inset-bottom));background:none;z-index:50;pointer-events:none}
.cv-dock .cv-btn{pointer-events:auto}
.cv-btn{display:block;width:100%;max-width:520px;margin:0 auto;height:56px;border-radius:28px;border:1px solid rgba(242,240,236,.2);box-shadow:0 12px 40px rgba(0,0,0,.6);font-family:inherit;font-size:15px;letter-spacing:.08em;cursor:pointer;background:#f2f0ec;color:#0e0e0f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 20px}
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
.cv-tile{opacity:0}
.cv-grid.go .cv-tile{animation:cvrise .7s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes cvrise{from{opacity:0;transform:translateY(18px) scale(.97)}to{opacity:1;transform:none}}
.cv-intro{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:24px;overflow:hidden}
.cv-curtain{position:absolute;top:0;bottom:0;width:51%;background:linear-gradient(180deg,#070707,#020202);transition:transform 1s cubic-bezier(.77,0,.18,1)}
.cv-curtain.left{left:0}
.cv-curtain.right{right:0}
.cv-intro.out .cv-curtain.left{transform:translateX(-101%)}
.cv-intro.out .cv-curtain.right{transform:translateX(101%)}
.cv-intro-glow{position:absolute;width:110vmax;height:110vmax;border-radius:50%;background:radial-gradient(circle,rgba(201,179,138,.18),rgba(201,179,138,0) 55%);opacity:0;animation:cvglow 2.8s ease-out forwards;transition:opacity .5s}
.cv-intro.out .cv-intro-glow{opacity:0!important}
@keyframes cvglow{0%{opacity:0;transform:scale(.5)}60%{opacity:1}100%{opacity:.75;transform:scale(1)}}
.cv-intro-stage{position:relative;width:min(560px,88vw);padding:clamp(34px,7vw,56px) clamp(22px,5vw,48px);text-align:center;transition:opacity .45s ease,transform .6s ease}
.cv-intro.out .cv-intro-stage{opacity:0;transform:scale(.97)}
.cv-intro.out .cv-intro-go{opacity:0!important;animation:none}
.cv-frame{position:absolute;inset:0}
.cv-frame.inner{inset:8px}
.cv-frame i{position:absolute;background:#c9b38a}
.cv-frame.inner i{background:rgba(201,179,138,.35)}
.cv-frame .t,.cv-frame .b{left:0;right:0;height:1px;transform:scaleX(0)}
.cv-frame .l,.cv-frame .r{top:0;bottom:0;width:1px;transform:scaleY(0)}
.cv-frame .t{top:0;transform-origin:left;animation:cvsx .7s .15s cubic-bezier(.65,0,.35,1) forwards}
.cv-frame .r{right:0;transform-origin:top;animation:cvsy .55s .8s cubic-bezier(.65,0,.35,1) forwards}
.cv-frame .b{bottom:0;transform-origin:right;animation:cvsx .7s .15s cubic-bezier(.65,0,.35,1) forwards}
.cv-frame .l{left:0;transform-origin:bottom;animation:cvsy .55s .8s cubic-bezier(.65,0,.35,1) forwards}
.cv-frame.inner i{animation-delay:.45s}.cv-frame.inner .r,.cv-frame.inner .l{animation-delay:1.05s}
@keyframes cvsx{to{transform:scaleX(1)}}
@keyframes cvsy{to{transform:scaleY(1)}}
.cv-corner{position:absolute;width:9px;height:9px;background:#c9b38a;transform:rotate(45deg) scale(0);animation:cvpop .5s 1.35s cubic-bezier(.2,1.4,.4,1) forwards}
.cv-corner.tl{top:-4px;left:-4px}.cv-corner.tr{top:-4px;right:-4px}.cv-corner.bl{bottom:-4px;left:-4px}.cv-corner.br{bottom:-4px;right:-4px}
@keyframes cvpop{to{transform:rotate(45deg) scale(1)}}
.cv-intro-logo{width:52px;opacity:0;animation:cvfade .8s .5s ease forwards}
.cv-intro-eyebrow{margin-top:16px;font-size:11px;color:#c9b38a;opacity:0;letter-spacing:1em;animation:cvtrack 1.1s .75s cubic-bezier(.2,.8,.2,1) forwards}
.cv-intro-title{margin-top:14px;font-size:clamp(32px,8vw,60px);line-height:1.05;opacity:0;filter:blur(10px);letter-spacing:.3em;
  background:linear-gradient(100deg,#f2f0ec 0%,#f2f0ec 40%,#e9d7ad 50%,#f2f0ec 60%,#f2f0ec 100%);background-size:250% 100%;background-position:100% 0;
  -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;
  animation:cvtitle 1.2s 1s cubic-bezier(.2,.8,.2,1) forwards,cvshine 1.4s 2s ease-in-out forwards}
.cv-intro-rule{width:0;height:1px;margin:20px auto 0;background:linear-gradient(90deg,transparent,#c9b38a,transparent);animation:cvrule 1s 1.5s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes cvrule{to{width:120px}}
.cv-intro-sub{margin-top:14px;font-size:11px;letter-spacing:.24em;color:#a3a19c;opacity:0;animation:cvfade .8s 1.8s ease forwards}
.cv-intro-go{position:absolute;bottom:calc(36px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);height:52px;padding:0 34px;border-radius:26px;border:1px solid rgba(201,179,138,.6);background:rgba(201,179,138,.08);color:#f2f0ec;font-family:inherit;font-size:13px;letter-spacing:.18em;cursor:pointer;white-space:nowrap;opacity:0;animation:cvfade .8s 2.4s ease forwards,cvpulse 2.4s 3.2s ease-in-out infinite;transition:opacity .4s,background .2s}
.cv-intro-go:hover{background:rgba(201,179,138,.18)}
@keyframes cvpulse{0%,100%{box-shadow:0 0 0 0 rgba(201,179,138,0)}50%{box-shadow:0 0 0 8px rgba(201,179,138,.08)}}
@keyframes cvfade{to{opacity:1}}
.cv-outro{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:24px;overflow:hidden;background:radial-gradient(80% 60% at 50% 42%,#15120d 0%,#050505 70%);animation:cvfade .5s ease both}
.cv-outro-glow{position:absolute;width:90vmax;height:90vmax;border-radius:50%;background:radial-gradient(circle,rgba(201,179,138,.2),rgba(201,179,138,0) 55%);animation:cvglow 2.4s ease-out forwards;opacity:0}
.cv-outro-inner{position:relative;text-align:center;max-width:520px}
.cv-seal{position:relative;width:148px;height:148px;margin:0 auto}
.cv-seal svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
.cv-seal circle{fill:none;stroke:#c9b38a;stroke-width:1.5;stroke-dasharray:352;stroke-dashoffset:352;animation:cvring 1.2s .2s cubic-bezier(.65,0,.35,1) forwards}
.cv-seal circle.ring2{stroke:rgba(201,179,138,.35);stroke-width:1;stroke-dasharray:315;stroke-dashoffset:315;animation-delay:.45s}
@keyframes cvring{to{stroke-dashoffset:0}}
.cv-seal-photo{position:absolute;inset:18px;border-radius:50%;overflow:hidden;background:#1c1c1d;display:flex;align-items:center;justify-content:center;color:#c9b38a;font-size:30px;opacity:0;transform:scale(.85);animation:cvpopin .7s .9s cubic-bezier(.2,1.2,.4,1) forwards}
.cv-seal-photo img{width:100%;height:100%;object-fit:cover}
@keyframes cvpopin{to{opacity:1;transform:none}}
.cv-seal-check{position:absolute;right:4px;bottom:8px;width:36px;height:36px;border-radius:50%;background:#c9b38a;color:#0e0e0f;display:flex;align-items:center;justify-content:center;font-size:18px;box-shadow:0 0 0 4px #0a0908;transform:scale(0);animation:cvcheck .5s 1.3s cubic-bezier(.2,1.5,.4,1) forwards}
@keyframes cvcheck{to{transform:scale(1)}}
.cv-outro-eyebrow{margin-top:28px;font-size:11px;color:#c9b38a;opacity:0;letter-spacing:1em;animation:cvtrack 1s 1.1s cubic-bezier(.2,.8,.2,1) forwards}
.cv-outro-title{margin-top:12px;font-size:clamp(28px,7vw,44px);line-height:1.1;color:#f2f0ec;opacity:0;filter:blur(8px);animation:cvtitle 1s 1.3s cubic-bezier(.2,.8,.2,1) forwards}
.cv-outro-choice{margin-top:12px;font-size:13px;letter-spacing:.1em;color:#a3a19c;opacity:0;animation:cvfade .7s 1.6s ease forwards}
.cv-outro-choice b{color:#f2f0ec;font-weight:400}
.cv-outro-sub{margin-top:16px;font-size:11px;letter-spacing:.2em;color:#8e8c88;opacity:0;animation:cvfade .7s 1.9s ease forwards}
.cv-outro-link{display:inline-block;margin-top:30px;padding:12px 26px;border-radius:24px;border:1px solid rgba(201,179,138,.45);color:#f2f0ec;text-decoration:none;font-size:12px;letter-spacing:.18em;opacity:0;animation:cvfade .7s 2.2s ease forwards}
.cv-spark{position:absolute;bottom:-10px;width:3px;height:3px;border-radius:50%;background:#e9d7ad;box-shadow:0 0 6px rgba(233,215,173,.8);opacity:0;animation-name:cvspark;animation-timing-function:ease-out;animation-iteration-count:infinite}
@keyframes cvspark{0%{opacity:0;transform:translateY(0)}15%{opacity:.9}100%{opacity:0;transform:translateY(-85vh)}}
.cv-intro-count{margin-top:22px;display:flex;align-items:baseline;justify-content:center;gap:12px;opacity:0;animation:cvfade .8s 2.1s ease forwards}
.cv-intro-count .n{font-size:clamp(30px,7vw,44px);color:#c9b38a;line-height:1;font-variant-numeric:tabular-nums}
.cv-intro-count .l{font-size:11px;letter-spacing:.24em;color:#a3a19c}
@keyframes cvtrack{from{opacity:0;letter-spacing:1em}to{opacity:1;letter-spacing:.42em}}
@keyframes cvtitle{to{opacity:1;filter:blur(0);letter-spacing:.02em}}
@keyframes cvshine{to{background-position:-50% 0}}
@media (prefers-reduced-motion: reduce){.cv-spark{display:none}.cv-tile,.cv-grid.go .cv-tile{animation:none;opacity:1}}
`;
