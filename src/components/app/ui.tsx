import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Construction,
  Droplets,
  HelpCircle,
  Lightbulb,
  Loader2,
  Trash2,
  Waves,
  Zap,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { STATUS_META, type ComplaintStatus } from '../../lib/civic.ts';

export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <main className={`min-h-screen bg-paper text-ink pt-24 pb-20 px-4 sm:px-6 lg:px-10 ${className}`}>
      <div className="mx-auto max-w-[1440px]">{children}</div>
    </main>
  );
}

export function PageTitle({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8 pb-6 border-b border-ink/10">
      <div>
        <span className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-signal">{eyebrow}</span>
        <h1 className="font-display text-3xl sm:text-5xl uppercase text-ink mt-1.5 leading-tight">{title}</h1>
        {subtitle && <p className="text-sm text-muted mt-2 max-w-2xl leading-relaxed">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`glass-panel rounded-3xl p-5 sm:p-7 ${className}`}>{children}</div>;
}

export function Spinner({ label = 'Loading civic records...' }: { label?: string }) {
  return (
    <div className="py-16 flex flex-col items-center justify-center gap-3 text-muted">
      <Loader2 className="w-6 h-6 animate-spin text-signal" />
      <span className="font-mono-tech text-xs uppercase tracking-widest">{label}</span>
    </div>
  );
}

export function Empty({
  title,
  body,
  actionLabel,
  actionTo,
}: {
  title: string;
  body: string;
  actionLabel?: string;
  actionTo?: string;
}) {
  return (
    <div className="glass-panel rounded-3xl p-10 text-center max-w-lg mx-auto my-8">
      <AlertCircle className="w-8 h-8 text-muted mx-auto mb-3" />
      <h3 className="font-display text-lg uppercase text-ink">{title}</h3>
      <p className="text-sm text-muted mt-2">{body}</p>
      {actionLabel && actionTo && (
        <Link to={actionTo} className="btn-primary mt-5">
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

export function StatusTag({ status }: { status: string }) {
  const meta = STATUS_META[status as ComplaintStatus] || STATUS_META.registered;
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono-tech text-[10px] uppercase tracking-wider font-medium"
      style={{ backgroundColor: meta.bg, color: meta.color }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
      {meta.short}
    </span>
  );
}

export function CategoryIcon({ category, className = 'w-4 h-4' }: { category: string; className?: string }) {
  switch (category) {
    case 'Potholes':
      return <Construction className={className} />;
    case 'Streetlight':
      return <Lightbulb className={className} />;
    case 'Drainage':
      return <Waves className={className} />;
    case 'Garbage':
      return <Trash2 className={className} />;
    case 'Water Leak':
      return <Droplets className={className} />;
    case 'Electric Pole':
      return <Zap className={className} />;
    default:
      return <HelpCircle className={className} />;
  }
}

export function Progress({ pct, color = '#e8290b' }: { pct: number; color?: string }) {
  return (
    <div className="h-2 rounded-full bg-ink/10 overflow-hidden">
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${Math.min(100, Math.max(4, pct))}%`, backgroundColor: color }}
      />
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="glass-panel rounded-2xl p-4 sm:p-5">
      <span className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-muted">{label}</span>
      <div className="font-display text-2xl sm:text-3xl text-ink mt-1.5">{value}</div>
      {hint && <div className="font-mono-tech text-[11px] text-muted mt-1">{hint}</div>}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-muted">{label}</span>
        {hint && <span className="text-[11px] text-muted">{hint}</span>}
      </div>
      {children}
    </label>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
}: {
  value: T;
  onChange: (v: T) => void;
  items: Array<{ id: T; label: string; count?: number }>;
}) {
  return (
    <div className="inline-flex flex-wrap gap-1.5 p-1 rounded-2xl bg-ink/8">
      {items.map((it) => {
        const active = value === it.id;
        return (
          <button
            key={it.id}
            type="button"
            onClick={() => onChange(it.id)}
            className={`px-3.5 py-2 rounded-xl font-mono-tech text-[11px] uppercase tracking-wider transition cursor-pointer ${
              active ? 'bg-ink text-white shadow-sm' : 'text-ink/75 hover:text-ink'
            }`}
          >
            {it.label}
            {typeof it.count === 'number' && (
              <span className={`ml-1.5 ${active ? 'text-white/75' : 'text-muted'}`}>({it.count})</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Alert({
  variant = 'error',
  children,
}: {
  variant?: 'error' | 'info' | 'success';
  children: ReactNode;
}) {
  const styles =
    variant === 'success'
      ? 'bg-civic-green/12 border-civic-green/35 text-emerald-950'
      : variant === 'info'
        ? 'bg-civic-blue/12 border-civic-blue/35 text-sky-950'
        : 'bg-signal/10 border-signal/35 text-red-950';

  return (
    <div className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm flex items-start gap-2.5 ${styles}`}>
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
      <div>{children}</div>
    </div>
  );
}
