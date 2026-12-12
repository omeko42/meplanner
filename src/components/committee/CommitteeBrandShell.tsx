'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { WeddingRingsIcon } from '@/components/WeddingRingsIcon';

interface CommitteeBrandShellProps {
  subtitle?: string;
  children: React.ReactNode;
}

/**
 * Shared MEPlan branded chrome (header, ambient Champagne-Gold backdrop & footer)
 * for `/panitia`, `/panitia/[token]` unlock gate, and `/panitia/daftar/[token]`.
 */
export const CommitteeBrandShell: React.FC<CommitteeBrandShellProps> = ({
  subtitle = 'Portal Kolaborasi Panitia',
  children,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-[radial-gradient(ellipse_at_top,_rgba(243,229,200,0.55)_0%,_rgba(250,246,238,0.92)_45%,_#FFFFFF_100%)] text-[#1C1610]">
      {/* Branded Top Header */}
      <header className="sticky top-0 z-30 bg-white/88 backdrop-blur-md border-b border-[#D4AF37]/30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 min-w-0 group"
          >
            <WeddingRingsIcon
              className="w-9 h-9 shrink-0 shadow-xs rounded-xl"
              withSquircleBg
            />
            <div className="min-w-0 leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-sm sm:text-base tracking-tight text-[#1C1610] group-hover:text-[#8B6914] transition-colors">
                  MEPlan
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-[#FAF3E3] border border-[#D4AF37]/40 text-[10px] font-extrabold text-[#8B6914]">
                  meplan.biz.id
                </span>
              </div>
              <p className="text-[11px] text-stone-500 font-medium truncate">
                {subtitle}
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold text-stone-600 hover:text-[#8B6914] hover:bg-[#FAF3E3]/70 transition-colors"
            >
              Beranda
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-[#FAF6EE] text-xs font-bold shadow-xs transition-colors whitespace-nowrap"
            >
              <span>Masuk Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-7 sm:py-10">
        {children}
      </main>

      {/* Branded Footer */}
      <footer className="border-t border-[#D4AF37]/25 bg-stone-950 text-stone-300 mt-auto">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <WeddingRingsIcon
              className="w-7 h-7 shrink-0 rounded-lg"
              withSquircleBg
            />
            <div>
              <p className="font-extrabold text-white leading-tight">
                MEPlan <span className="text-[#D4AF37] font-semibold">• Event &amp; Wedding Workspace</span>
              </p>
              <p className="text-[11px] text-stone-400">
                Undangan digital eksklusif, daftar tamu &amp; ruang kolaborasi panitia real-time.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Terenkripsi AES-256 &amp; Cloudflare
            </span>
            <Link href="/login" className="hover:text-[#D4AF37] transition-colors">
              Login Tim
            </Link>
            <Link href="/privacy" className="hover:text-[#D4AF37] transition-colors">
              Privasi
            </Link>
            <Link href="/terms" className="hover:text-[#D4AF37] transition-colors">
              Syarat
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
