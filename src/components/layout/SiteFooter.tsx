'use client';

import { useRouter } from 'next/navigation';
import { BrandLogo } from '../ui/LogoMark';
import { cx } from '../../lib/format';
import { PROPERTY_TYPES, TRENDING } from '../../lib/catalog';

const COLUMNS: Array<[string, Array<[string, string]>]> = [
  ['Popular localities', TRENDING.map((l): [string, string] => [`Homes in ${l}`, `/browse?search=${encodeURIComponent(l)}`])],
  ['Property types', PROPERTY_TYPES.filter((t) => t.id !== 'nri' && t.id !== 'senior').map((t): [string, string] => [`${t.label}${t.sub ? ' ' + t.sub : ''}`, `/browse?type=${t.id}`])],
  ['Services', [['NRI Services', '/browse?nri=1'], ['Organic homes', '/organic'], ['Senior-friendly homes', '/browse?type=senior'], ['Sell your property', '/sell'], ['Help & FAQs', '/help'], ['Customer support', '/support']]],
  ['Builtglory', [['About', '/about'], ['Privacy & data', '/settings/privacy'], ['Terms of Service', '/legal?doc=Terms%20of%20Service'], ['Privacy Policy', '/legal?doc=Privacy%20Policy']]],
];

/** Site footer link directory (every route except Buy, which fills the viewport with list + map). */
export function SiteFooter() {
  const router = useRouter();
  return (
    <footer className="border-t border-ink-200 bg-white mt-16">
      <div className="mx-auto w-full max-w-[1280px] px-6 lg:px-10 py-10">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {COLUMNS.map(([h, links]) => (
            <div key={h}>
              <h3 className="text-[14px] font-bold text-ink-900 mb-3">{h}</h3>
              <ul className={cx('space-y-2', h === 'Property types' && 'columns-2 gap-4 space-y-0')}>
                {links.map(([l, href]) => <li key={l} className={h === 'Property types' ? 'mb-2 break-inside-avoid' : ''}><button type="button" onClick={() => router.push(href)} className="text-[13.5px] text-ink-700 hover:text-brand-700 hover:underline text-left">{l}</button></li>)}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 pt-6 border-t border-ink-200 flex flex-col md:flex-row md:items-center gap-4 justify-between">
          <button type="button" onClick={() => router.push('/')} aria-label="Builtglory home" className="flex items-center gap-2.5 shrink-0 self-start"><BrandLogo className="h-10 w-auto" /></button>
          <p className="text-[12.5px] text-ink-500">© {new Date().getFullYear()} Builtglory · Verified real estate, zero brokerage · Chennai, India</p>
        </div>
      </div>
    </footer>
  );
}
