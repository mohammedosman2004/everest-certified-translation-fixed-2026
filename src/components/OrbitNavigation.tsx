import React, { useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, RotateCw, Sparkles, X } from 'lucide-react';
import type { Lang } from '../types';

export interface OrbitNavigationItem {
  id: string;
  ar: string;
  en: string;
  icon: React.ReactNode;
  badge?: number;
}

export interface OrbitNavigationGroup {
  id: string;
  ar: string;
  en: string;
  items: OrbitNavigationItem[];
}

interface OrbitNavigationProps {
  lang: Lang;
  audience: 'admin' | 'public';
  actorName?: string;
  groups: OrbitNavigationGroup[];
  onSelect: (id: string) => void;
  onClose: () => void;
}

export const OrbitNavigation: React.FC<OrbitNavigationProps> = ({
  lang,
  audience,
  actorName,
  groups,
  onSelect,
  onClose,
}) => {
  const isAr = lang === 'ar';
  const isAdmin = audience === 'admin';
  const [activeGroup, setActiveGroup] = useState('all');
  const [playing, setPlaying] = useState(true);
  const [reverse, setReverse] = useState(false);

  const allItems = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const activeItems = activeGroup === 'all'
    ? allItems
    : groups.find((group) => group.id === activeGroup)?.items || [];
  const innerItems = activeItems.slice(0, Math.min(7, activeItems.length));
  const outerItems = activeItems.slice(innerItems.length);

  const renderNodes = (items: OrbitNavigationItem[]) =>
    items.map((item, index) => {
      const angle = (360 / items.length) * index;
      return (
        <div
          key={item.id}
          className="everest-orbit-node"
          style={{
            '--orbit-angle': `${angle}deg`,
            '--orbit-counter-angle': `${-angle}deg`,
          } as React.CSSProperties}
        >
          <button
            type="button"
            onClick={() => onSelect(item.id)}
            className="everest-orbit-node-button"
            title={isAr ? item.ar : item.en}
            aria-label={isAr ? `فتح ${item.ar}` : `Open ${item.en}`}
          >
            <span className="everest-orbit-node-content">
              <span className="everest-orbit-node-icon">{item.icon}</span>
              <span className="everest-orbit-node-label">{isAr ? item.ar : item.en}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="everest-orbit-node-badge">{item.badge > 99 ? '99+' : item.badge}</span>
              )}
            </span>
          </button>
        </div>
      );
    });

  return (
    <section
      className={`everest-command-orbit ${reverse ? 'is-reverse' : ''}`}
      data-playing={playing}
      aria-labelledby="everest-orbit-navigation-title"
    >
      <div className="everest-command-orbit-header">
        <div>
          <div className="everest-command-orbit-eyebrow">
            <Sparkles className="h-3.5 w-3.5" />
            {isAdmin
              ? isAr ? 'مركز إيفرست التفاعلي' : 'EVEREST Interactive Command'
              : isAr ? 'اكتشف إيفرست' : 'Explore EVEREST'}
          </div>
          <h2 id="everest-orbit-navigation-title">
            {isAdmin
              ? isAr
                ? `أهلاً ${actorName || ''}، كل أدوات التشغيل في مدار واحد`
                : `Welcome ${actorName || ''}, your command center`
              : isAr
                ? 'خدمات ومداخل إيفرست في مكان واحد'
                : 'EVEREST services and destinations in one place'}
          </h2>
          <p>
            {isAdmin
              ? isAr
                ? 'اختَر وحدة لفتحها، أو صفِّ الوحدات حسب مجال العمل.'
                : 'Select a live module or filter the orbit by team.'
              : isAr
                ? 'اضغط على القسم أو الخدمة التي تريدها للانتقال إليها.'
                : 'Choose a section or service to go directly to it.'}
          </p>
        </div>
        <div className="everest-orbit-header-actions">
          <div className="everest-orbit-counter" aria-live="polite">
            <span className="everest-orbit-counter-dot" />
            <span>{activeItems.length}</span>
            {isAdmin
              ? isAr ? 'وحدة متاحة' : 'modules available'
              : isAr ? 'وجهة متاحة' : 'destinations available'}
          </div>
          <button
            type="button"
            className="everest-orbit-close"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق قائمة الأقسام' : 'Close module menu'}
          >
            <X className="h-4 w-4" />
            {isAr ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>

      <div
        className="everest-orbit-filters"
        role="group"
        aria-label={isAdmin
          ? isAr ? 'تصفية وحدات الإدارة' : 'Filter admin modules'
          : isAr ? 'تصفية أقسام الموقع' : 'Filter site destinations'}
      >
        <button
          type="button"
          className={activeGroup === 'all' ? 'is-active' : ''}
          onClick={() => setActiveGroup('all')}
        >
          {isAdmin
            ? isAr ? 'كل الوحدات' : 'All modules'
            : isAr ? 'كل الأقسام' : 'All sections'} <span>{allItems.length}</span>
        </button>
        {groups.map((group) => (
          <button
            key={group.id}
            type="button"
            className={activeGroup === group.id ? 'is-active' : ''}
            onClick={() => setActiveGroup(group.id)}
          >
            {isAr ? group.ar : group.en} <span>{group.items.length}</span>
          </button>
        ))}
      </div>

      <div
        className="everest-orbit-stage"
        dir="ltr"
        aria-label={isAdmin
          ? isAr ? 'رسم تفاعلي لوحدات لوحة الإدارة' : 'Interactive admin modules orbit'
          : isAr ? 'رسم تفاعلي لأقسام موقع إيفرست' : 'Interactive EVEREST site navigation orbit'}
      >
        <div className="everest-orbit-ambient" aria-hidden="true" />
        <div className="everest-orbit-ring everest-orbit-ring-outer" aria-hidden="true" />
        <div className="everest-orbit-ring everest-orbit-ring-inner" aria-hidden="true" />
        <div className="everest-orbit-ring everest-orbit-ring-core" aria-hidden="true" />
        <div className="everest-orbit-track everest-orbit-track-outer">
          {renderNodes(outerItems)}
        </div>
        <div className="everest-orbit-track everest-orbit-track-inner">
          {renderNodes(innerItems)}
        </div>

        <button
          type="button"
          onClick={() => onSelect(isAdmin ? 'dashboard' : 'home')}
          className="everest-orbit-core"
          aria-label={isAdmin
            ? isAr ? 'فتح لوحة القيادة' : 'Open executive dashboard'
            : isAr ? 'العودة للرئيسية' : 'Go to homepage'}
        >
          <span className="everest-orbit-core-halo" aria-hidden="true" />
          <span className="everest-orbit-core-mark">E</span>
          <span className="everest-orbit-core-title">
            {isAdmin ? isAr ? 'لوحة القيادة' : 'Command Center' : isAr ? 'الرئيسية' : 'Home'}
          </span>
          <span className="everest-orbit-core-caption">
            {isAdmin
              ? isAr ? 'إدارة إيفرست' : 'EVEREST Operations'
              : isAr ? 'إيفرست للترجمة' : 'EVEREST Translation'}
          </span>
        </button>
      </div>

      <div className="everest-orbit-controls">
        <button type="button" onClick={() => setReverse((value) => !value)}>
          {reverse ? <RotateCw className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
          {isAr ? (reverse ? 'لف الدائرة يميناً' : 'لف الدائرة يساراً') : (reverse ? 'Rotate right' : 'Rotate left')}
        </button>
        <button type="button" className="everest-orbit-play" onClick={() => setPlaying((value) => !value)}>
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {isAr ? (playing ? 'إيقاف الحركة' : 'تشغيل الحركة') : (playing ? 'Pause motion' : 'Resume motion')}
        </button>
        <span className="everest-orbit-hint">
          {isAr ? 'الحركة تتوقف عند التركيز أو المرور لتسهيل الاختيار' : 'Orbit pauses on hover or keyboard focus'}
        </span>
      </div>
    </section>
  );
};
