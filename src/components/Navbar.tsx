import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppView, CompanyInfo, Lang, UserRole } from '../types';
import { ASSETS } from '../data/seedData';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  view: AppView;
  lang: Lang;
  role: UserRole;
  company: CompanyInfo;
  onNavigate: (view: AppView, sectionId?: string) => void;
  onToggleLang: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  view,
  lang,
  role,
  company,
  onNavigate,
  onToggleLang,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAr = lang === 'ar';

  const navItems: Array<{ label: string; target: AppView; section?: string }> = [
    { label: isAr ? 'الخدمات' : 'Services', target: 'home', section: 'services-section' },
    { label: isAr ? 'حاسبة التسعير' : 'Pricing', target: 'home', section: 'calculator-section' },
    { label: isAr ? 'بوابة العملاء' : 'Client Portal', target: 'portal' },
    { label: isAr ? 'الفروع' : 'Branches', target: 'home', section: 'branches-section' },
  ];

  const handleLink = (target: AppView, section?: string) => {
    setMobileOpen(false);
    onNavigate(target, section);
  };

  return (
    <header className="no-print sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand Identity */}
        <button
          type="button"
          onClick={() => handleLink('home')}
          className="flex items-center gap-3 shrink-0 text-start group"
        >
          <img
            src={ASSETS.crest}
            alt="EVEREST Certified Translation Crest"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover ring-2 ring-[#C89B3C]/60 shadow-xs"
          />
          <span className="text-lg font-extrabold tracking-tight text-[#0B2D4D] whitespace-nowrap">
            {isAr ? company.nameAr : 'EVEREST'}
          </span>
        </button>

        {/* Zone 2: Primary Navigation */}
        <nav className="hidden lg:flex items-center gap-7" aria-label="Main Navigation">
          {navItems.map((item) => {
            const active = view === item.target && !item.section;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleLink(item.target, item.section)}
                className={`text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'text-[#0B2D4D] underline underline-offset-8 decoration-[#B68A35] decoration-2'
                    : 'text-slate-600 hover:text-[#0B2D4D]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleLink('admin')}
            className={`text-sm font-semibold whitespace-nowrap transition-colors ${
              view === 'admin'
                ? 'text-[#B68A35] underline underline-offset-8 decoration-[#B68A35] decoration-2'
                : role === 'admin' || role === 'staff'
                ? 'text-[#B68A35] hover:text-[#0B2D4D]'
                : 'text-slate-600 hover:text-[#0B2D4D]'
            }`}
          >
            {isAr ? 'لوحة الإدارة' : 'Admin'}
          </button>
        </nav>

        {/* Zone 3: Primary Action */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          <PWAInstallButton lang={lang} />
          <button
            type="button"
            onClick={onToggleLang}
            className="text-xs font-bold text-slate-500 hover:text-[#0B2D4D] whitespace-nowrap transition-colors"
            aria-label="Toggle Language"
          >
            {isAr ? 'EN' : 'عربي'}
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'calculator-section')}
            className="px-4 py-2 rounded-lg bg-[#0B2D4D] text-white text-sm font-semibold whitespace-nowrap hover:bg-[#071E35] transition-colors"
          >
            {isAr ? 'اطلب ترجمة الآن' : 'Start Order'}
          </button>
        </div>

        {/* Mobile menu trigger */}
        <div className="flex lg:hidden items-center gap-2">
          <PWAInstallButton lang={lang} compact />
          <button
            type="button"
            onClick={onToggleLang}
            className="text-xs font-bold text-slate-600 px-2 py-1"
          >
            {isAr ? 'EN' : 'عربي'}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="p-2 rounded-lg text-slate-700 hover:bg-slate-100"
            aria-label="Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-white border-t border-slate-200 px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleLink(item.target, item.section)}
              className="block w-full text-start px-3 py-2.5 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleLink('pay')}
            className="block w-full text-start px-3 py-2.5 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {isAr ? 'بوابة الدفع الإلكتروني' : 'Online Payment'}
          </button>
          <button
            type="button"
            onClick={() => handleLink('admin')}
            className="block w-full text-start px-3 py-2.5 rounded-lg text-sm font-semibold text-[#B68A35] hover:bg-amber-50"
          >
            {isAr ? 'لوحة الإدارة التنفيذية' : 'Enterprise Admin OS'}
          </button>
          <div className="pt-2 space-y-2">
            <PWAInstallButton lang={lang} fullWidth />
            <button
              type="button"
              onClick={() => handleLink('home', 'calculator-section')}
              className="w-full px-4 py-2.5 rounded-lg bg-[#0B2D4D] text-white text-sm font-semibold text-center"
            >
              {isAr ? 'اطلب ترجمة الآن' : 'Start Certified Order'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
