import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="bg-ink text-white border-t border-white/12 py-12 px-4 sm:px-6 lg:px-12">
      <div className="mx-auto max-w-[1440px] flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div>
          <div className="font-display text-2xl">
            FIXURU<span className="text-signal">.</span>
          </div>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-white/55 mt-2">
            Bengaluru Civic Issue Reporting & Ward Dispatch Platform
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 font-mono-tech text-[11px] uppercase tracking-[0.16em] text-white/75">
          <Link to="/wards" className="hover:text-white">369 Wards</Link>
          <Link to="/reports" className="hover:text-white">City Reports</Link>
          <Link to="/report" className="hover:text-white">Submit Issue</Link>
          <Link to="/signin" className="hover:text-white">Gmail Sign In</Link>
          <Link to="/admin/signin" className="hover:text-white">Admin Access</Link>
        </div>
      </div>
    </footer>
  );
}
