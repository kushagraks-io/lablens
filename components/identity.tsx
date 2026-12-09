import { Activity } from 'lucide-react';

export function Identity({ href = '/' }: { href?: string }) {
  return (
    <a href={href} className="identity" aria-label="LabLens home">
      <span className="brand-mark">
        <Activity size={22} />
      </span>
      Lab<span>Lens</span>
      <b>.</b>
    </a>
  );
}
