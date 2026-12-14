import { Camera, Cpu, MapPin, ShieldCheck, Wrench } from 'lucide-react';
import { Reveal } from './Reveal.tsx';

const STEPS = [
  {
    no: '01',
    icon: Camera,
    title: 'Snap the street hazard',
    body: 'Take a quick live photo or upload from your phone. Gemini AI detects potholes, dark streetlights, clogged drains, or garbage blackspots.',
  },
  {
    no: '02',
    icon: MapPin,
    title: 'Exact Bengaluru ward match',
    body: 'Drop your pin on Google Maps or tap GPS. Our 369-ward GeoJSON engine identifies your GBA Bengaluru ward boundary and nearest street address.',
  },
  {
    no: '03',
    icon: Cpu,
    title: 'Auto-assigned nearest Worker Team',
    body: 'On registration, complaints route automatically to the nearest GBA, BWSSB, BESCOM, or BSWML Worker Team with instant crew alerts.',
  },
  {
    no: '04',
    icon: Wrench,
    title: 'Field repairs & photo proof',
    body: 'Worker Teams log progress updates on site and attach after-repair evidence photos so every ticket has an auditable before/after trail.',
  },
  {
    no: '05',
    icon: ShieldCheck,
    title: 'Resident verification vote',
    body: 'Citizens verify whether the street is truly fixed. Dissatisfied votes automatically reopen the ticket back to the assigned Worker Team.',
  },
];

export function Workflow() {
  return (
    <section id="workflow" className="py-24 px-4 sm:px-6 lg:px-12">
      <div className="mx-auto max-w-[1440px]">
        <Reveal>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <div>
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-signal">
                Five-Stage Civic Pipeline
              </span>
              <h2 className="font-display text-3xl sm:text-5xl uppercase text-ink mt-2">
                From Street Photo to Verified Repair.
              </h2>
            </div>
            <p className="max-w-md text-sm text-muted leading-relaxed">
              Built for transparent municipal accountability across all 369 Bengaluru wards, with Gmail OTP login and
              real-time updates.
            </p>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5">
          {STEPS.map((s, idx) => {
            const Icon = s.icon;
            return (
              <Reveal key={s.no} delay={idx * 70}>
                <div className="glass-panel rounded-3xl p-6 h-full flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-6">
                      <span className="font-mono-tech text-xs font-semibold text-signal">{s.no}</span>
                      <div className="w-10 h-10 rounded-2xl bg-ink text-white flex items-center justify-center">
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>
                    <h3 className="font-display text-lg uppercase text-ink leading-snug">{s.title}</h3>
                    <p className="text-sm text-muted leading-relaxed mt-3">{s.body}</p>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
