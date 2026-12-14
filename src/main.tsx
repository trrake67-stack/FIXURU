import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Tier 1 Google Maps Demo Key Quota Exhaustion Defense
declare global {
  interface Window {
    gm_authFailure?: () => void;
    __gmpQuotaTriggered?: boolean;
  }
}

function triggerQuotaBanner() {
  if (window.__gmpQuotaTriggered) return;
  window.__gmpQuotaTriggered = true;
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
}

window.gm_authFailure = () => {
  triggerQuotaBanner();
};

const origConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  const joined = args.map((a) => (typeof a === 'string' ? a : String(a ?? ''))).join(' ');
  if (
    joined.includes('OverQuotaMapError') ||
    joined.includes('QuotaExceededError') ||
    joined.includes('RESOURCE_EXHAUSTED')
  ) {
    triggerQuotaBanner();
  }
  origConsoleError(...args);
};

createRoot(document.getElementById('root')!).render(<App />);
