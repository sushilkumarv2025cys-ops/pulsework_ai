import { useState } from 'react';
import { Logo } from '@/components/Logo';
import { Scene } from '@/components/Scene';
import { Tilt } from '@/components/Motion';
import type { View } from '@/lib/DataContext';

interface HomeProps {
  onNavigate: (view: View) => void;
}

const cards = [
  {
    title: 'Task Board',
    description: 'Four columns. Every task visible. Zero clutter.',
    action: 'tasks' as View,
    cta: 'Open board',
  },
  {
    title: 'Live Dashboard',
    description: 'Completion, workload, and momentum in one glance.',
    action: 'dashboard' as View,
    cta: 'View stats',
  },
  {
    title: 'Team Roster',
    description: 'Who is doing what, and how much is done.',
    action: 'team' as View,
    cta: 'Meet the team',
  },
];

export function HomeView({ onNavigate }: HomeProps) {
  return (
    <div className="relative">
      <section className="relative overflow-hidden">
        <Scene />
        <div className="relative max-w-6xl mx-auto px-6 py-24 sm:py-32 flex flex-col items-center text-center">
          <div className="mb-8">
            <Logo size="lg" />
          </div>
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-neutral-900 leading-[1.08] max-w-3xl">
            Feel the pulse of{' '}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: 'linear-gradient(90deg, #F59E0B, #DC2626)' }}
            >
              your team
            </span>
          </h1>
          <p className="mt-6 text-lg text-neutral-600 leading-relaxed max-w-xl">
            Tasks, teammates, and progress — brought together in one warm, energetic workspace.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => onNavigate('dashboard')}
              className="px-8 py-3.5 rounded-xl text-white font-semibold shadow-lg shadow-red-500/30 hover:shadow-xl hover:-translate-y-0.5 transition-all"
              style={{ background: 'linear-gradient(135deg, #F97316, #DC2626)' }}
            >
              Open Dashboard
            </button>
            <button
              onClick={() => onNavigate('tasks')}
              className="px-8 py-3.5 rounded-xl bg-white/80 backdrop-blur border border-amber-300 text-amber-900 font-semibold hover:bg-white hover:-translate-y-0.5 transition-all shadow-md"
            >
              View Tasks
            </button>
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-6 pb-24">
        <div className="grid sm:grid-cols-3 gap-6">
          {cards.map((card) => (
            <Tilt key={card.title} className="h-full">
              <button
                onClick={() => onNavigate(card.action)}
                className="w-full h-full text-left rounded-2xl border border-amber-100 bg-white/80 backdrop-blur p-7 shadow-lg shadow-red-500/5 hover:shadow-xl hover:shadow-red-500/15 transition-shadow"
              >
                <div
                  className="h-2 w-10 rounded-full"
                  style={{ background: 'linear-gradient(90deg, #F59E0B, #DC2626)' }}
                />
                <h3 className="mt-4 text-lg font-bold text-neutral-900">{card.title}</h3>
                <p className="mt-2 text-sm text-neutral-600 leading-relaxed">{card.description}</p>
                <span className="mt-5 inline-block text-sm font-semibold text-red-600">
                  {card.cta} →
                </span>
              </button>
            </Tilt>
          ))}
        </div>
      </section>

      <footer className="border-t border-amber-100 bg-white/70 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <Logo size="sm" />
          <p className="text-xs text-neutral-400">© 2026 Pulse Work AI</p>
        </div>
      </footer>
    </div>
  );
}
