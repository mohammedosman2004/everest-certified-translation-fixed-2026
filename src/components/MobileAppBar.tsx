import React from 'react';
import { Calculator, Home, LocateFixed, Shield, UserCircle2 } from 'lucide-react';
import type { AppView, Lang, UserRole } from '../types';

interface MobileAppBarProps {
  view: AppView;
  lang: Lang;
  role: UserRole;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export const MobileAppBar: React.FC<MobileAppBarProps> = ({
  view,
  lang,
  role,
  onNavigate,
}) => {
  const isAr = lang === 'ar';

  const items: Array<{
    id: string;
    label: string;
    target: AppView;
    section?: string;
    icon: React.ReactNode;
    active: boolean;
  }> = [
    {
      id: 'home',
      label: isAr ? 'الرئيسية' : 'Home',
      target: 'home',
      icon: <Home className="w-4 h-4" />,
      active: view === 'home',
    },
    {
      id: 'calc',
      label: isAr ? 'التسعير' : 'Quote',
      target: 'home',
      section: 'calculator-section',
      icon: <Calculator className="w-4 h-4" />,
      active: false,
    },
    {
      id: 'portal',
      label: isAr ? 'العملاء' : 'Portal',
      target: 'portal',
      icon: <UserCircle2 className="w-4 h-4" />,
      active: view === 'portal',
    },
    {
      id: 'attendance',
      label: isAr ? 'البصمة' : 'GPS',
      target: 'attendance',
      icon: <LocateFixed className="w-4 h-4" />,
      active: view === 'attendance',
    },
    {
      id: 'admin',
      label: isAr ? 'الإدارة' : 'Admin',
      target: 'admin',
      icon: <Shield className="w-4 h-4" />,
      active: view === 'admin',
    },
  ];

  return (
    <nav
      aria-label={isAr ? 'شريط تنقل تطبيق الموبايل' : 'Mobile App Navigation'}
      className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(7,30,53,0.08)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-15">
        {items.map((item) => {
          const isGold = item.id === 'admin' && (role === 'admin' || role === 'staff');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.target, item.section)}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition-colors ${
                item.active
                  ? 'text-[#0B2D4D] bg-[#0B2D4D]/5 border-t-2 border-[#B68A35]'
                  : isGold
                  ? 'text-[#B68A35]'
                  : 'text-slate-500 hover:text-[#0B2D4D]'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
