import React, { useState, useEffect } from 'react';
import { img } from '../lib/img';
import { supabase } from '../lib/supabase';
import KineticTitle from './KineticTitle';

const ResidentsGrid = () => {
    const [residentsData, setResidentsData] = useState([]);

    useEffect(() => {
        let active = true;
        supabase
            .from('residents')
            // Только публичные поля карточки (без phone, login_password и пр.).
            .select('id,name,company,niche,photo_url,website,brief,is_president,sort_order')
            .eq('is_published', true)
            .order('sort_order')
            .then(({ data }) => {
                if (!active) return;
                setResidentsData((data || []).map(r => ({
                    name: r.name,
                    company: r.company,
                    niche: r.niche,
                    photo: r.photo_url,
                    website: r.website,
                    brief: r.brief,
                    isPresident: r.is_president,
                })));
            });
        return () => { active = false; };
    }, []);

    const president = residentsData.find(r => r.isPresident);
    const otherResidents = residentsData.filter(r => !r.isPresident);

    const [visibleCount, setVisibleCount] = useState(5);

    const visibleResidents = otherResidents.slice(0, visibleCount);
    const hasMore = visibleCount < otherResidents.length;

    const handleShowMore = () => {
        setVisibleCount(prev => prev + 10);
    };

    return (
        <section id="members" className="section">
            <div className="container">
                <div style={{ marginBottom: '80px', textAlign: 'center' }}>
                    <h2 className="section-title">
                        <KineticTitle>РЕЗИДЕНТЫ</KineticTitle>
                    </h2>
                </div>

                {/* President Block */}
                {president && (
                    <a
                        href={president.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="liquid-glass reveal-hidden"
                        style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: '40px',
                            padding: '40px',
                            marginBottom: '80px',
                            borderRadius: '30px',
                            border: '1px solid rgba(255,255,255,0.15)',
                            textDecoration: 'none',
                            cursor: president.website ? 'pointer' : 'default',
                            transition: 'all 0.5s cubic-bezier(0.16, 1, 0.3, 1)'
                        }}
                    >
                        <div style={{ flex: '1 1 300px', maxWidth: '400px' }}>
                            <img
                                src={img(president.photo, 1000, 75)}
                                alt={president.name}
                                style={{
                                    width: '100%',
                                    aspectRatio: '3/4',
                                    objectFit: 'cover',
                                    borderRadius: '20px',
                                    transition: 'transform 0.5s ease'
                                }}
                            />
                        </div>
                        <div style={{ flex: '1 1 300px', textAlign: 'left' }}>
                            <div style={{
                                display: 'inline-block',
                                padding: '8px 16px',
                                border: '1px solid rgba(255,255,255,0.3)',
                                borderRadius: '50px',
                                marginBottom: '20px',
                                fontSize: '0.8rem',
                                letterSpacing: '0.2em',
                                textTransform: 'uppercase',
                                color: '#ccc'
                            }}>
                                PRESIDENT 2026
                            </div>
                            <h2 style={{ fontSize: '3.5rem', marginBottom: '10px', lineHeight: '1.1', color: 'white' }}>{president.name}</h2>
                            <p style={{ fontSize: '1.2rem', color: '#fff', marginBottom: '10px', fontWeight: 600 }}>
                                {president.niche}
                            </p>
                            <p style={{ fontSize: '1rem', color: '#aaa', marginBottom: '30px', fontFamily: 'Trajan Pro 3, serif' }}>
                                Основатель <span style={{ color: 'white' }}>{president.company}</span>
                            </p>
                            <p style={{ fontFamily: 'Trajan Pro 3, serif', lineHeight: '1.6', color: '#ccc', maxWidth: '500px' }}>
                                Лидер сообщества, объединяющий сильных предпринимателей для создания масштабных изменений.
                            </p>
                        </div>
                    </a>
                )}

                <div className="residents-grid" style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                    gap: '15px'
                }}>
                    {visibleResidents.map((resident, index) => {
                        const CardContent = (
                            <div className="resident-card-portrait" style={{ cursor: resident.website ? 'pointer' : 'default' }}>
                                <img
                                    src={img(resident.photo, 400, 78)}
                                    loading="lazy"
                                    decoding="async"
                                    alt={resident.name}
                                    className="resident-placeholder"
                                    style={{
                                        objectFit: 'cover',
                                        transition: 'transform 0.8s cubic-bezier(0.16, 1, 0.3, 1)'
                                    }}
                                />
                                <div className="card-overlay">
                                    <h3 style={{ marginBottom: '8px' }}>{resident.name}</h3>
                                    <p style={{ fontSize: '0.7rem', color: '#fff', opacity: 0.9, marginBottom: '6px' }}>{resident.company}</p>
                                    <p style={{ color: '#999', fontSize: '0.7rem', fontWeight: 600, marginBottom: '4px', opacity: 0.75 }}>{resident.niche}</p>
                                    {resident.brief && <p className="resident-brief" style={{
                                        fontSize: '0.62rem',
                                        opacity: 0,
                                        maxHeight: 0,
                                        lineHeight: '1.4',
                                        marginTop: '10px',
                                        color: '#ccc',
                                        transition: 'opacity 0.4s ease, max-height 0.4s ease, margin-top 0.4s ease',
                                        overflow: 'hidden'
                                    }}>{resident.brief}</p>}
                                </div>
                            </div>
                        );

                        return resident.website ? (
                            <a
                                key={index}
                                href={resident.website}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ textDecoration: 'none' }}
                            >
                                {CardContent}
                            </a>
                        ) : (
                            <div key={index}>{CardContent}</div>
                        );
                    })}
                </div>

                {hasMore && (
                    <div className="flex justify-center" style={{ marginTop: '60px' }}>
                        <button onClick={handleShowMore} className="btn">
                            ПОКАЗАТЬ ЕЩЕ
                        </button>
                    </div>
                )}
            </div>
        </section>
    );
};

export default ResidentsGrid;
