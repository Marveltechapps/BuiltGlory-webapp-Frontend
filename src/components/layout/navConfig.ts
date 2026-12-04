export interface NavSub { href: string; label: string }
export interface NavItem {
  href: string;
  icon: string;
  label: string;
  unreadBadge?: boolean;
  authOnly?: boolean;
  match?: (path: string) => boolean;
  subs?: NavSub[];
}
export interface NavGroup { group: string; items: NavItem[]; authOnly?: boolean }

const listingDeal = /^\/listings\/[^/]+\/(deal-confirmed|payment-schedule|registration)$/;
const listingFlow = /^\/listings\/[^/]+(\/(offer|accept-offer|counter|counter-sent|sold))?$/;

export const NAV: NavGroup[] = [
  { group: 'Discover', items: [
    { href: '/', icon: 'layout-dashboard', label: 'Home', match: (p) => p === '/' },
    { href: '/browse', icon: 'search', label: 'Buy', match: (p) => p === '/browse' || p === '/nri-maintenance' || /^\/properties\/[^/]+$/.test(p) },
    { href: '/sell', icon: 'tag', label: 'Sell' },
    { href: '/organic', icon: 'sprout', label: 'Organic' },
  ] },
  { group: 'Activity', authOnly: true, items: [
    { href: '/notifications', icon: 'bell', label: 'Notifications', unreadBadge: true },
  ] },
  { group: 'Account', items: [
    { href: '/profile', icon: 'user', label: 'Profile', match: (p) => p.startsWith('/profile') },
    { href: '/enquiries', icon: 'inbox', label: 'My Enquiries', match: (p) => p.startsWith('/enquiries') },
    { href: '/visits', icon: 'calendar', label: 'My Visits' },
    { href: '/deals', icon: 'handshake', label: 'My Deals', match: (p) => p === '/deals' || listingDeal.test(p) },
    { href: '/listings', icon: 'history', label: 'Sell History', match: (p) => p === '/listings' || listingFlow.test(p) },
    { href: '/favorites', icon: 'heart', label: 'Saved Properties', authOnly: true },
    { href: '/settings', icon: 'settings', label: 'Settings', match: (p) => p.startsWith('/settings') || p === '/about' || p === '/legal', subs: [
      { href: '/settings/account', label: 'Account Settings' },
      { href: '/settings/notifications', label: 'Notification Settings' },
      { href: '/settings/app', label: 'App Settings' },
    ] },
    { href: '/help', icon: 'circle-help', label: 'Help & Support', match: (p) => p.startsWith('/help') || p.startsWith('/support'), subs: [
      { href: '/help', label: 'FAQs' },
      { href: '/support', label: 'Customer Support' },
      { href: '/support/call', label: 'Call Us' },
    ] },
  ] },
];

export const isActive = (item: NavItem, path: string) => (item.match ? item.match(path) : path === item.href);
