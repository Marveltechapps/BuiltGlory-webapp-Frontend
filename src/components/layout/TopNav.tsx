'use client';

import { Suspense, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Icon } from '../ui/Icon';
import { BrandLogo } from '../ui/LogoMark';
import { cx, initials } from '../../lib/format';
import { displayName } from '../../lib/user';
import { ORGANIC_SUBS, PROPERTY_TYPES } from '../../lib/catalog';
import { useSession } from '../../context/SessionContext';

type MenuId = 'buy' | 'sell' | 'nri' | 'senior' | 'organic' | 'help' | 'account';
type LinkSpec = [label: string, href: string, gated?: boolean];

const HOME_TYPES = PROPERTY_TYPES.filter((t) => t.id !== 'nri' && t.id !== 'senior');
const typeName = (t: { label: string; sub: string }) => `${t.label}${t.sub ? ' ' + t.sub : ''}`;

const MENUS: Partial<Record<MenuId, Array<[title: string, links: LinkSpec[]]>>> = {
  buy: [
    ['Homes for sale', [['All homes', '/browse?all=1'], ...HOME_TYPES.slice(0, 6).map((t): LinkSpec => [typeName(t), `/browse?type=${t.id}`])]],
    ['Special homes', HOME_TYPES.slice(6).map((t): LinkSpec => [typeName(t), `/browse?type=${t.id}`])],
    ['Buyer services', [['NRI Services', '/browse?nri=1'], ['Senior-friendly homes', '/browse?type=senior'], ['Saved homes', '/favorites', true], ['My visits', '/visits', true]]],
  ],
  sell: [
    ['Sell your property', [['List your property', '/sell'], ['Senior Citizen assisted selling', '/sell?type=senior', true], ['Sell history', '/listings', true]]],
    ['Learn', [['Selling FAQs', '/help'], ['Talk to an expert', '/support/call']]],
  ],
  organic: [['Organic', ORGANIC_SUBS.map(([k, l]): LinkSpec => [k === 'all' ? 'All organic' : l, `/organic?sub=${k}`])]],
  help: [['Get help', [['Help & FAQs', '/help'], ['Customer support', '/support'], ['Call us', '/support/call'], ['Live chat', '/support/live-chat', true]]]],
};

export const ACCOUNT_MENU: Array<[icon: string, label: string, href: string]> = [
  ['user', 'Profile', '/profile'], ['inbox', 'My Enquiries', '/enquiries'], ['calendar', 'My Visits', '/visits'], ['handshake', 'My Deals', '/deals'],
  ['history', 'Sell History', '/listings'], ['heart', 'Saved Properties', '/favorites'], ['bell', 'Notifications', '/notifications'],
  ['settings', 'Settings', '/settings'], ['circle-help', 'Help & Support', '/help'],
];

const BUY_PATHS = /^\/(browse|search|compare)(\/|$)|^\/properties\//;
const SELL_PATHS = /^\/(sell|listings)(\/|$)/;
const HELP_PATHS = /^\/(help|support)(\/|$)/;

interface NavState { menu: MenuId | null; setMenu: (m: MenuId | null) => void; to: (href: string, gated?: boolean) => void }

function NavLink({ id, label, active, href, nav }: { id: MenuId; label: string; active: boolean; href: string; nav: NavState }) {
  const cols = MENUS[id];
  const { menu, setMenu, to } = nav;
  return (
    <div className="relative h-full flex items-center" onMouseEnter={() => cols && setMenu(id)} onMouseLeave={() => cols && setMenu(null)}
      onFocus={() => cols && setMenu(id)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setMenu(null); }}>
      <button type="button" onClick={() => to(href)} aria-haspopup={cols ? 'true' : undefined} aria-expanded={cols ? menu === id : undefined}
        className={cx('h-full px-2.5 xl:px-3 text-[14px] xl:text-[15px] font-bold border-b-[3px] transition whitespace-nowrap', active ? (id === 'organic' ? 'border-emerald-600 text-emerald-700' : 'border-brand-600 text-brand-700') : 'border-transparent text-ink-900 hover:text-brand-700')}>{label}</button>
      {cols && menu === id && (
        <div className="absolute left-0 top-full z-50 bg-white rounded-b-lg border border-ink-200 shadow-[0_12px_32px_rgba(0,0,0,.18)] p-5 flex gap-8 fade-in">
          {cols.map(([title, links]) => (
            <div key={title} className="min-w-[180px]">
              <div className="text-[12px] font-bold uppercase tracking-wide text-ink-500 mb-2">{title}</div>
              <ul className="space-y-0.5">{links.map(([l, h, gated]) => <li key={l}><button type="button" onClick={() => to(h, gated)} className="w-full text-left text-[14px] text-ink-900 py-1.5 hover:text-brand-700 hover:underline whitespace-nowrap">{l}</button></li>)}</ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Left links: their active state depends on `?type=senior` / `?nri=1`, so they read the query string. */
function PrimaryLinks({ nav }: { nav: NavState }) {
  const path = usePathname();
  const q = useSearchParams();
  const onBrowse = path === '/browse';
  const isSenior = onBrowse && q.get('type') === 'senior';
  const isNri = onBrowse && !!q.get('nri');
  return (
    <>
      <NavLink id="buy" label="Buy" href="/browse" active={BUY_PATHS.test(path) && !isSenior && !isNri} nav={nav} />
      <NavLink id="sell" label="Sell" href="/sell" active={SELL_PATHS.test(path)} nav={nav} />
      <NavLink id="nri" label="NRI Services" href="/browse?nri=1" active={isNri} nav={nav} />
      <NavLink id="senior" label="Senior Citizen" href="/browse?type=senior" active={isSenior} nav={nav} />
      <NavLink id="organic" label="Organic" href="/organic" active={path === '/organic'} nav={nav} />
    </>
  );
}

function IconBtn({ label, onClick, className = '', children }: { label: string; onClick: () => void; className?: string; children: ReactNode }) {
  return <button type="button" onClick={onClick} aria-label={label} className={cx('relative self-center w-10 h-10 grid place-items-center rounded-lg hover:bg-ink-100', className)}>{children}</button>;
}

/** Top navigation: links left · logo centre · account right, with hover mega-menus. */
export function TopNav({ onMenu, onAuth }: { onMenu: () => void; onAuth: (mode: 'login' | 'signup') => void }) {
  const path = usePathname();
  const router = useRouter();
  const { user, signedIn, requireAuth, openLogout, unreadCount } = useSession();
  const [menu, setMenu] = useState<MenuId | null>(null);
  const to = (href: string, gated?: boolean) => { setMenu(null); if (gated) requireAuth(() => router.push(href)); else router.push(href); };
  const nav: NavState = { menu, setMenu, to };
  const name = displayName(user);
  return (
    <header className="h-[72px] shrink-0 bg-white border-b border-ink-200 grid grid-cols-[1fr_auto_1fr] items-stretch px-4 lg:px-6 relative z-50">
      <div className="flex items-stretch min-w-0">
        <button type="button" onClick={onMenu} aria-label="Open menu" className="lg:hidden self-center w-10 h-10 grid place-items-center rounded-lg hover:bg-ink-100"><Icon name="menu" size={22} color="#0F172A" /></button>
        <nav aria-label="Primary" className="hidden lg:flex items-stretch">
          <Suspense fallback={null}><PrimaryLinks nav={nav} /></Suspense>
        </nav>
      </div>
      <div className="flex items-center justify-center">
        <button type="button" onClick={() => to('/')} aria-label="Builtglory home" className="flex items-center gap-2.5 shrink-0"><BrandLogo className="h-8 min-[400px]:h-10 w-auto" /></button>
      </div>
      <div className="flex items-stretch justify-end gap-1 min-w-0">
        <div className="hidden lg:flex items-stretch"><NavLink id="help" label="Help" href="/help" active={HELP_PATHS.test(path)} nav={nav} /></div>
        <IconBtn label="Search" onClick={() => to('/search')}><Icon name="search" size={20} color="#0F172A" /></IconBtn>
        {signedIn ? (
          <>
            <IconBtn label="Saved properties" onClick={() => to('/favorites')} className="hidden sm:grid"><Icon name="heart" size={20} color="#0F172A" /></IconBtn>
            <IconBtn label="Notifications" onClick={() => to('/notifications')}>
              <Icon name="bell" size={20} color="#0F172A" />
              {unreadCount > 0 && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-600 ring-2 ring-white"></span>}
            </IconBtn>
            <div className="relative self-center">
              <button type="button" onClick={() => setMenu(menu === 'account' ? null : 'account')} aria-haspopup="true" aria-expanded={menu === 'account'} aria-label="Account menu" className="ml-1 w-10 h-10 rounded-full bg-gradient-to-br from-brand-500 to-brand-700 grid place-items-center text-white text-[13px] font-bold">{initials(name)}</button>
              {menu === 'account' && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenu(null)}></div>
                  <div className="absolute right-0 top-12 z-50 w-64 bg-white rounded-lg border border-ink-200 shadow-[0_12px_32px_rgba(0,0,0,.18)] py-2 fade-in">
                    <div className="px-4 py-2 border-b border-ink-100 mb-1"><div className="text-[14px] font-bold text-ink-900 truncate">{name}</div>{user?.email && <div className="text-[12px] text-ink-500 truncate">{user.email}</div>}</div>
                    {ACCOUNT_MENU.map(([ic, l, h]) => (
                      <button type="button" key={h} onClick={() => to(h)} className={cx('w-full flex items-center gap-3 px-4 h-10 text-[14px] text-left transition', path === h ? 'text-brand-700 font-bold bg-brand-50' : 'text-ink-900 hover:bg-ink-100')}><Icon name={ic} size={17} />{l}</button>
                    ))}
                    <div className="border-t border-ink-100 mt-1 pt-1"><button type="button" onClick={() => { setMenu(null); openLogout(); }} className="w-full flex items-center gap-3 px-4 h-10 text-[14px] text-rose-700 hover:bg-rose-50"><Icon name="log-out" size={17} />Log out</button></div>
                  </div>
                </>
              )}
            </div>
          </>
        ) : (
          <div className="flex items-center gap-1 ml-1">
            <button type="button" onClick={() => onAuth('login')} className="h-10 px-2 sm:px-3 rounded-lg text-[14px] sm:text-[15px] font-bold text-ink-900 hover:text-brand-700 transition whitespace-nowrap">Sign in</button>
            <button type="button" onClick={() => onAuth('signup')} className="hidden sm:block h-10 px-4 rounded-lg bg-brand-600 text-white text-[14px] font-bold hover:bg-brand-700 transition">Join</button>
          </div>
        )}
      </div>
    </header>
  );
}
