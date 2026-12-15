import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Empty } from './ui';
import { showToast } from './helpers';

// Обратная связь из приложения: «Настройки → Сообщить о проблеме».
// Таблица app_feedback (миграция 2026-12-15_app_feedback.sql в 26ClubAPP).

export const FeedbackTab = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('app_feedback')
      .select('*, residents(name, company)')
      .order('created_at', { ascending: false });
    if (error) showToast('Ошибка: ' + error.message, 'err');
    setRows(data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const setStatus = async (id, status) => {
    const { error } = await supabase.from('app_feedback').update({ status }).eq('id', id);
    if (error) return showToast('Ошибка: ' + error.message, 'err');
    load();
  };

  if (loading) return <div className="loading"><span className="spinner" /></div>;

  const fresh = rows.filter(r => r.status === 'new').length;

  return (
    <>
      <div className="section-head">
        <div>
          <div className="section-title">Обратная связь</div>
          <div className="section-sub">{rows.length} сообщений, новых: {fresh}</div>
        </div>
      </div>

      <div className="tbl-wrap">
        <table>
          <thead>
            <tr><th>Резидент</th><th>Сообщение</th><th>Версия</th><th>Дата</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const resident = r.residents || {};
              return (
                <tr key={r.id} style={r.status === 'done' ? { opacity: 0.55 } : undefined}>
                  <td>
                    <div className="cell-title">{resident.name || '—'}</div>
                    {resident.company && <div className="cell-sub">{resident.company}</div>}
                  </td>
                  <td style={{ whiteSpace: 'pre-wrap', maxWidth: 480 }}>{r.message}</td>
                  <td className="td-num">{r.app_version || '—'}{r.platform ? ` · ${r.platform}` : ''}</td>
                  <td className="td-date">{new Date(r.created_at).toLocaleString('ru')}</td>
                  <td>
                    <div className="td-actions">
                      {r.status === 'new'
                        ? <button className="btn btn-outline btn-sm" onClick={() => setStatus(r.id, 'done')}>Решено</button>
                        : <button className="btn btn-outline btn-sm" onClick={() => setStatus(r.id, 'new')}>Вернуть</button>}
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={5}><Empty icon={MessageSquare} text="Сообщений пока нет" /></td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
};
