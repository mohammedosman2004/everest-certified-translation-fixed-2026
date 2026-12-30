import React from 'react';
import type { AppView, CompanyInfo, Lang } from '../types';
import { ASSETS } from '../data/seedData';

interface FooterProps {
  company: CompanyInfo;
  lang: Lang;
  onNavigate: (view: AppView, sectionId?: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ company, lang, onNavigate }) => {
  const isAr = lang === 'ar';

  return (
    <footer className="no-print everest-reveal bg-[#071E35] text-slate-300 border-t border-slate-800">
      <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10 py-12 sm:py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src={ASSETS.crest}
                alt="EVEREST Certified Translation Crest"
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-cover border border-white/15"
              />
              <div>
                <div className="text-base font-extrabold text-white">
                  {isAr ? company.nameAr : company.nameEn}
                </div>
                <div className="text-xs text-slate-400">{company.isoCert}</div>
              </div>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed max-w-md">
              {isAr ? company.taglineAr : company.taglineEn}.{' '}
              {isAr ? company.addressAr : company.addressEn}.
            </p>
            <div className="text-xs text-slate-400 font-mono-num space-y-1">
              <div>{company.phone} · {company.email}</div>
              <div>InstaPay: {company.instapayHandle}</div>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-bold text-white">
              {isAr ? 'الخدمات والأقسام' : 'Services & Portal'}
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => onNavigate('home', 'services-section')} className="hover:text-white transition">
                  {isAr ? 'دليل خدمات الترجمة' : 'Translation Services'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('home', 'calculator-section')} className="hover:text-white transition">
                  {isAr ? 'حاسبة الأسعار الفورية' : 'Instant Quote Calculator'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('portal')} className="hover:text-white transition">
                  {isAr ? 'بوابة العملاء وتتبع الطلبات' : 'Client Portal & Orders'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('pay')} className="hover:text-white transition">
                  {isAr ? 'بوابة الدفع الإلكتروني' : 'Hosted Online Checkout'}
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-bold text-white">
              {isAr ? 'منظومة التشغيل' : 'Operations'}
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button type="button" onClick={() => onNavigate('admin')} className="hover:text-white transition">
                  {isAr ? 'نظام الإدارة التنفيذية (Admin OS)' : 'Enterprise Admin OS'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('attendance')} className="hover:text-white transition">
                  {isAr ? 'تسجيل حضور الموظفين' : 'Staff Attendance Desk'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('home', 'branches-section')} className="hover:text-white transition">
                  {isAr ? 'الفروع والأسئلة الشائعة' : 'Branches & FAQ'}
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div>
            © {new Date().getFullYear()} {isAr ? company.nameAr : company.nameEn}.{' '}
            {isAr ? 'جميع الحقوق محفوظة.' : 'All rights reserved.'}
          </div>
          <div>{isAr ? 'القاهرة · الجيزة · الإسكندرية' : 'Cairo · Giza · Alexandria'}</div>
        </div>
      </div>
    </footer>
  );
};
