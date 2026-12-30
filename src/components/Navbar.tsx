import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, Calculator, CreditCard, FileText, Home, LocateFixed, MapPin, Menu, Shield, ShoppingBag, Users, UserCircle2 } from 'lucide-react';
import type { AppView, CompanyInfo, Lang, UserRole } from '../types';
import { ASSETS } from '../data/seedData';
import { PWAInstallButton } from './PWAInstallButton';
import { OrbitNavigation, type OrbitNavigationGroup } from './OrbitNavigation';

interface NavbarProps {
  lang: Lang;
  role: UserRole;
  company: CompanyInfo;
  onNavigate: (view: AppView, sectionId?: string) => void;
  onToggleLang: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  lang,
  role,
  company,
  onNavigate,
  onToggleLang,
}) => {
  const [orbitOpen, setOrbitOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const isAr = lang === 'ar';

  const groups = useMemo<OrbitNavigationGroup[]>(() => [
    {
      id: 'explore',
      ar: 'اكتشف خدمات إيفرست',
      en: 'Explore EVEREST',
      items: [
        { id: 'home', ar: 'الرئيسية', en: 'Home', icon: <Home /> },
        { id: 'services', ar: 'الخدمات المعتمدة', en: 'Certified Services', icon: <Briefcase /> },
        { id: 'pricing', ar: 'حاسبة التسعير', en: 'Pricing Calculator', icon: <Calculator /> },
        { id: 'team', ar: 'المترجمون', en: 'Our Translators', icon: <Users /> },
        { id: 'projects', ar: 'مشروعاتنا', en: 'Our Projects', icon: <FileText /> },
      ],
    },
    {
      id: 'clients',
      ar: 'العملاء والطلبات',
      en: 'Clients & Orders',
      items: [
        { id: 'order', ar: 'ابدأ طلب ترجمة', en: 'Start an Order', icon: <ShoppingBag /> },
        { id: 'portal', ar: 'بوابة العملاء', en: 'Client Portal', icon: <UserCircle2 /> },
        { id: 'pay', ar: 'بوابة الدفع الإلكتروني', en: 'Online Payment', icon: <CreditCard /> },
      ],
    },
    {
      id: 'company',
      ar: 'إيفرست والفروع',
      en: 'EVEREST & Offices',
      items: [
        { id: 'branches', ar: 'الفروع والأسئلة الشائعة', en: 'Branches & FAQs', icon: <MapPin /> },
        { id: 'attendance', ar: 'حضور الموظفين', en: 'Staff Attendance', icon: <LocateFixed /> },
        {
          id: 'admin',
          ar: role === 'admin' || role === 'staff' ? 'لوحة الإدارة التنفيذية' : 'لوحة الإدارة',
          en: 'Enterprise Admin',
          icon: <Shield />,
        },
      ],
    },
  ], [role]);

  const handleLink = (target: AppView, section?: string) => {
    onNavigate(target, section);
  };

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    if (orbitOpen) {
      document.body.style.overflow = 'hidden';
      dialogRef.current?.querySelector<HTMLElement>('button')?.focus();
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!orbitOpen) return;
      if (event.key === 'Escape') {
        setOrbitOpen(false);
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (orbitOpen) {
        document.body.style.overflow = previousOverflow;
        previousFocus?.focus();
      }
    };
  }, [orbitOpen]);

  const navigateTo = (id: string) => {
    const destinations: Record<string, { target: AppView; section?: string }> = {
      home: { target: 'home' },
      services: { target: 'home', section: 'services-section' },
      pricing: { target: 'home', section: 'calculator-section' },
      order: { target: 'home', section: 'calculator-section' },
      team: { target: 'home', section: 'team-section' },
      projects: { target: 'home', section: 'team-section' },
      portal: { target: 'portal' },
      pay: { target: 'pay' },
      branches: { target: 'home', section: 'branches-section' },
      attendance: { target: 'attendance' },
      admin: { target: 'admin' },
    };
    const destination = destinations[id];
    if (!destination) return;
    setOrbitOpen(false);
    handleLink(destination.target, destination.section);
  };

  const menuButton = (
    <button
      type="button"
      onClick={() => setOrbitOpen(true)}
      className="inline-flex items-center gap-2 rounded-xl border border-[#B68A35]/40 bg-[#071E35] px-3 py-2 text-xs font-extrabold text-[#E8C983] shadow-sm transition hover:bg-[#0B2D4D]"
      aria-label={isAr ? 'فتح قائمة الموقع المدارية' : 'Open orbital site menu'}
      aria-haspopup="dialog"
      aria-expanded={orbitOpen}
      title={isAr ? 'اضغط لاستكشاف أقسام وخدمات إيفرست' : 'Explore EVEREST sections and services'}
    >
      <Menu className="h-4 w-4" />
      <span className="hidden sm:inline">{isAr ? 'استكشف الموقع' : 'Explore'}</span>
    </button>
  );

  return (
    <>
      <header className="no-print everest-nav-enter sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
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

        <nav className="hidden lg:flex flex-1 justify-center" aria-label={isAr ? 'قائمة الموقع الرئيسية' : 'Main site menu'}>
          {menuButton}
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
          {menuButton}
        </div>
      </div>
      </header>
      {orbitOpen && (
      <div
        className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-[#020b16]/80 p-2 backdrop-blur-md sm:p-5"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setOrbitOpen(false);
        }}
      >
        <div
          ref={dialogRef}
          className="everest-orbit-dialog-shell w-full max-w-6xl"
          role="dialog"
          aria-modal="true"
          aria-label={isAr ? 'قائمة أقسام وخدمات الموقع' : 'Site sections and services'}
        >
          <OrbitNavigation
            lang={lang}
            audience="public"
            groups={groups}
            onClose={() => setOrbitOpen(false)}
            onSelect={navigateTo}
          />
        </div>
      </div>
      )}
    </>
  );
};
