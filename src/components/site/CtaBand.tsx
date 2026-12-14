import { Link } from 'react-router-dom';
import { ArrowRight, Map } from 'lucide-react';
import { Reveal } from './Reveal.tsx';

export function CtaBand() {
  return (
    <section id="cta" className="py-28 px-4 sm:px-6 lg:px-12 text-white">
      <div className="mx-auto max-w-[1440px]">
        <Reveal>
          <div className="rounded-[2rem] border border-white/15 bg-white/6 backdrop-blur-md p-8 sm:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-2xl">
              <span className="font-mono-tech text-[10px] uppercase tracking-[0.24em] text-signal-hot">
                Join 369 Bengaluru Wards
              </span>
              <h2 className="font-display text-4xl sm:text-6xl uppercase leading-[0.96] mt-3">
                See Something Broken? Put It On The City Map.
              </h2>
              <p className="text-sm sm:text-base text-white/75 mt-4 leading-relaxed">
                Sign in with your Gmail OTP in seconds as a Citizen or Field Worker, submit geo-tagged evidence, or track
                existing repairs in your neighbourhood.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3.5 shrink-0">
              <Link to="/report" className="btn-primary">
                File a Report <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link to="/wards" className="btn-outline !text-white !border-white/30 hover:!bg-white/10">
                <Map className="w-3.5 h-3.5" /> Open Ward Map
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
