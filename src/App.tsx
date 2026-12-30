import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGoogle, signOutUser, testFirestoreConnection } from './firebase';
import {
  loadPublicCatalog,
  resolveUserRole,
  upsertUserProfile,
  type PublicCatalogBundle,
} from './services/firestoreService';
import {
  DEFAULT_BRANCHES,
  DEFAULT_COMPANY,
  DEFAULT_FAQS,
  DEFAULT_PRICING,
  DEFAULT_PROJECTS,
  DEFAULT_PROMOS,
  DEFAULT_SERVICES,
  DEFAULT_STATS,
  DEFAULT_TESTIMONIALS,
  DEFAULT_TRANSLATORS,
} from './data/seedData';
import type { AppView, Lang, TestimonialItem, ToastMessage, UserRole } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { PublicWebsite } from './components/PublicWebsite';
import { ClientPortal } from './components/ClientPortal';
import { PaymentCheckout } from './components/PaymentCheckout';
import { StaffAttendance } from './components/StaffAttendance';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { MobileAppBar } from './components/MobileAppBar';
import { OfflineIndicator } from './components/PWAInstallButton';

export default function App() {
  const [lang, setLang] = useState<Lang>('ar');
  const [view, setView] = useState<AppView>(() => {
    const params = new URLSearchParams(window.location.search);
    const path = window.location.pathname.toLowerCase();
    if (params.get('pay')) return 'pay';
    if (path.includes('/attendance')) return 'attendance';
    if (path.includes('/portal') || path.includes('/client')) return 'portal';
    if (path.includes('/payment') || path.includes('/pay')) return 'pay';
    if (
      params.get('view') === 'admin' ||
      path.includes('/admin') ||
      window.location.hash.toLowerCase() === '#admin'
    ) {
      return 'admin';
    }
    return 'home';
  });
  const [checkoutLinkId, setCheckoutLinkId] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('pay') || params.get('payment_link') || '';
  });

  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>('guest');
  const [staffSession, setStaffSession] = useState<import('./types').StaffSession | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [catalog, setCatalog] = useState<PublicCatalogBundle>({
    company: DEFAULT_COMPANY,
    pricing: DEFAULT_PRICING,
    stats: DEFAULT_STATS,
    faqs: DEFAULT_FAQS,
    services: DEFAULT_SERVICES,
    translators: DEFAULT_TRANSLATORS,
    projects: DEFAULT_PROJECTS,
    branches: DEFAULT_BRANCHES,
    testimonials: DEFAULT_TESTIMONIALS,
    promos: DEFAULT_PROMOS,
  });

  const pushToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const refreshPublicCatalog = useCallback(async () => {
    const loaded = await loadPublicCatalog();
    try {
      const res = await fetch('/api/public/catalog');
      const json = await res.json();
      if (res.ok && json?.ok) {
        setCatalog({
          ...loaded,
          ...(Array.isArray(json.services) && json.services.length ? { services: json.services } : {}),
          ...(json.pricing ? { pricing: json.pricing } : {}),
          ...(json.company ? { company: json.company } : {}),
          ...(Array.isArray(json.promoCodes) && json.promoCodes.length ? { promos: json.promoCodes } : {}),
          ...(Array.isArray(json.translators) && json.translators.length ? { translators: json.translators } : {}),
          ...(Array.isArray(json.stats) && json.stats.length ? { stats: json.stats } : {}),
          ...(Array.isArray(json.projects) && json.projects.length ? { projects: json.projects } : {}),
          ...(Array.isArray(json.faqs) && json.faqs.length ? { faqs: json.faqs } : {}),
          ...(Array.isArray(json.branches) && json.branches.length ? { branches: json.branches } : {}),
        });
        return;
      }
    } catch {
      // Fallback to Firestore/default catalog
    }
    setCatalog(loaded);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!('IntersectionObserver' in window)) {
      document.querySelectorAll<HTMLElement>('.everest-reveal').forEach((target) => target.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' },
    );
    const observedTargets = new WeakSet<HTMLElement>();
    const observeTargets = (root: HTMLElement) => {
      if (root.matches('.everest-reveal') && !observedTargets.has(root)) {
        observedTargets.add(root);
        observer.observe(root);
      }
      root.querySelectorAll<HTMLElement>('.everest-reveal').forEach((target) => {
        if (observedTargets.has(target)) return;
        observedTargets.add(target);
        observer.observe(target);
      });
    };
    observeTargets(document.body);

    const mutations = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach((node) => {
        if (node instanceof HTMLElement) observeTargets(node);
      }));
    });
    mutations.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, []);

  const exchangeFirebaseAdminSession = useCallback(async (fbUser: User) => {
    try {
      const idToken = await fbUser.getIdToken();
      const res = await fetch('/api/staff-auth/firebase-exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const json = await res.json();
      if (res.ok && json?.ok && json.token && json.account) {
        setStaffSession({ token: json.token, account: json.account });
        return true;
      }
    } catch (err) {
      console.warn('Firebase admin session exchange skipped:', err);
    }
    return false;
  }, []);

  useEffect(() => {
    testFirestoreConnection();
    refreshPublicCatalog();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        const resolved = await resolveUserRole(fbUser.uid, fbUser.email);
        setRole(resolved);
        upsertUserProfile(fbUser.uid, fbUser.displayName || 'EVEREST Client', fbUser.email || '').catch(() => {});
        if (resolved === 'admin') {
          await exchangeFirebaseAdminSession(fbUser);
        }
      } else {
        setRole('guest');
        setStaffSession((prev) => (prev?.account.id === 'firebase-super-admin' ? null : prev));
      }
    });
    return () => unsub();
  }, [refreshPublicCatalog, exchangeFirebaseAdminSession]);

  const handleSignIn = useCallback(async (): Promise<User | null> => {
    try {
      const cred = await signInWithGoogle();
      const resolved = await resolveUserRole(cred.user.uid, cred.user.email);
      setRole(resolved);
      if (resolved === 'admin') {
        await exchangeFirebaseAdminSession(cred.user);
      }
      pushToast(
        lang === 'ar' ? `أهلاً بك، ${cred.user.displayName || 'عميل إيفرست'}` : `Welcome, ${cred.user.displayName || 'Client'}`,
        'success'
      );
      return cred.user;
    } catch (err: unknown) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
      let msgAr = 'لم يكتمل تسجيل الدخول عبر Google. حاول مرة أخرى أو استخدم اسم المستخدم وكلمة المرور.';
      let msgEn = 'Google sign-in did not complete. Please retry or use username & password.';
      if (code === 'auth/popup-blocked') {
        msgAr = 'المتصفح منع نافذة تسجيل الدخول (Pop-up). يرجى السماح بالنوافذ المنبثقة لهذا الموقع أو الدخول باسم المستخدم وكلمة المرور.';
        msgEn = 'Sign-in pop-up was blocked by the browser. Allow pop-ups or use username & password.';
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        msgAr = 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
        msgEn = 'Sign-in window was closed before completing.';
      } else if (code === 'auth/unauthorized-domain') {
        msgAr = 'هذا النطاق غير مفعل لتسجيل الدخول بـ Google حالياً — يمكنك الدخول مباشرة باسم المستخدم وكلمة المرور.';
        msgEn = 'This domain is not authorized for Google Sign-In yet — please use username & password.';
      } else if (code === 'auth/network-request-failed') {
        msgAr = 'تعذر الاتصال بخدمة Google بسبب الشبكة. تحقق من الاتصال وحاول مجدداً.';
        msgEn = 'Network error reaching Google sign-in. Check your connection and retry.';
      }
      pushToast(lang === 'ar' ? msgAr : msgEn, 'error');
      console.warn('Sign-in error:', code || err);
      return null;
    }
  }, [lang, pushToast, exchangeFirebaseAdminSession]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    setRole('guest');
    setStaffSession((prev) => (prev?.account.id === 'firebase-super-admin' ? null : prev));
    pushToast(lang === 'ar' ? 'تم تسجيل الخروج بنجاح' : 'Signed out successfully', 'info');
  }, [lang, pushToast]);

  const handleNavigate = useCallback((target: AppView, sectionId?: string) => {
    setView(target);
    const pathByView: Record<AppView, string> = {
      home: '/',
      services: '/',
      portal: '/portal',
      team: '/',
      projects: '/',
      about: '/',
      attendance: '/attendance',
      pay: '/pay',
      admin: '/admin',
    };
    const nextUrl = new URL(pathByView[target], window.location.origin);
    if (target === 'pay' && checkoutLinkId) nextUrl.searchParams.set('pay', checkoutLinkId);
    if (sectionId) nextUrl.hash = sectionId;
    window.history.pushState({ view: target, sectionId }, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
    if (sectionId) {
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [checkoutLinkId]);

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const path = window.location.pathname.toLowerCase();
      let nextView: AppView = 'home';
      if (params.get('pay') || path.includes('/pay') || path.includes('/payment')) nextView = 'pay';
      else if (path.includes('/attendance')) nextView = 'attendance';
      else if (path.includes('/portal') || path.includes('/client')) nextView = 'portal';
      else if (path.includes('/admin')) nextView = 'admin';
      setView(nextView);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleOpenCheckout = useCallback((linkId: string) => {
    setCheckoutLinkId(linkId);
    setView('pay');
    const url = new URL('/pay', window.location.origin);
    url.searchParams.set('pay', linkId);
    window.history.pushState({ view: 'pay', checkoutLinkId: linkId }, '', `${url.pathname}${url.search}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleTestimonialAdded = useCallback((item: TestimonialItem) => {
    setCatalog((prev) => ({
      ...prev,
      testimonials: [item, ...prev.testimonials],
    }));
  }, []);

  const effectiveRole: UserRole = staffSession
    ? staffSession.account.isSuperAdmin
      ? 'admin'
      : 'staff'
    : role;

  return (
    <ErrorBoundary>
      <div className="min-h-[100dvh] w-full flex flex-col bg-[#F8FAFC] text-[#0F172A] overflow-x-clip pb-16 lg:pb-0">
        <Navbar
          lang={lang}
          role={effectiveRole}
          company={catalog.company}
          onNavigate={handleNavigate}
          onToggleLang={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
        />

        <div key={view} className="flex-1 w-full flex flex-col everest-page-enter">
          {view === 'home' && (
            <PublicWebsite
              lang={lang}
              user={user}
              company={catalog.company}
              pricing={catalog.pricing}
              stats={catalog.stats}
              faqs={catalog.faqs}
              services={catalog.services}
              translators={catalog.translators}
              projects={catalog.projects}
              branches={catalog.branches}
              testimonials={catalog.testimonials}
              promos={catalog.promos}
              onSignIn={handleSignIn}
              onNavigate={handleNavigate}
              onOpenCheckout={handleOpenCheckout}
              onTestimonialAdded={handleTestimonialAdded}
              onToast={pushToast}
            />
          )}

          {view === 'portal' && (
            <ClientPortal
              user={user}
              role={effectiveRole}
              lang={lang}
              company={catalog.company}
              onSignIn={async () => {
                await handleSignIn();
              }}
              onSignOut={handleSignOut}
              onNavigate={handleNavigate}
              onOpenCheckout={handleOpenCheckout}
              onToast={pushToast}
            />
          )}

          {view === 'pay' && (
            <PaymentCheckout
              initialLinkId={checkoutLinkId}
              lang={lang}
              user={user}
              role={effectiveRole}
              company={catalog.company}
              promos={catalog.promos}
              onSignIn={handleSignIn}
              onToast={pushToast}
            />
          )}

          {view === 'attendance' && (
            <StaffAttendance
              lang={lang}
              user={user}
              role={effectiveRole}
              staffSession={staffSession}
              branches={catalog.branches}
              onSignIn={handleSignIn}
              onToast={pushToast}
            />
          )}

          {view === 'admin' && (
            <AdminDashboard
              lang={lang}
              user={user}
              role={role}
              staffSession={staffSession}
              company={catalog.company}
              pricing={catalog.pricing}
              services={catalog.services}
              branches={catalog.branches}
              translators={catalog.translators}
              testimonials={catalog.testimonials}
              promos={catalog.promos}
              stats={catalog.stats}
              projects={catalog.projects}
              faqs={catalog.faqs}
              onSignInGoogle={handleSignIn}
              onStaffSessionChange={setStaffSession}
              onOpenCheckout={handleOpenCheckout}
              onRefreshPublicCatalog={refreshPublicCatalog}
              onUpdateLocalCatalog={(patch) => setCatalog((prev) => ({ ...prev, ...patch }))}
              onExitAdmin={() => handleNavigate('home')}
              onToast={pushToast}
            />
          )}
        </div>

        {view !== 'admin' && (
          <Footer company={catalog.company} lang={lang} onNavigate={handleNavigate} />
        )}

        <MobileAppBar view={view} lang={lang} role={effectiveRole} onNavigate={handleNavigate} />
        <OfflineIndicator lang={lang} />

        {/* Toast Notifications Stack */}
        <div className="no-print fixed bottom-20 lg:bottom-5 inset-x-3 sm:inset-x-auto sm:end-5 z-50 space-y-2 sm:max-w-sm sm:w-full pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto px-4 py-3 rounded-xl shadow-lg border text-xs font-bold ${
                t.tone === 'error'
                  ? 'bg-red-900 text-white border-red-800'
                  : t.tone === 'success'
                  ? 'bg-[#0B2D4D] text-white border-[#B68A35]'
                  : 'bg-slate-900 text-white border-slate-700'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      </div>
    </ErrorBoundary>
  );
}
