import type { ContentItem } from '../../types/misc';

/** Same topics as the customer app Help & FAQs grid. */
export const FAQ_TOPICS: { id: string; label: string; icon: string }[] = [
  { id: 'buying', label: 'Buying', icon: 'home' },
  { id: 'selling', label: 'Selling', icon: 'tag' },
  { id: 'legal', label: 'Legal', icon: 'scale' },
  { id: 'payment', label: 'Payment', icon: 'wallet' },
  { id: 'nri', label: 'NRI', icon: 'globe' },
  { id: 'app', label: 'App Usage', icon: 'smartphone' },
  { id: 'account', label: 'Account', icon: 'user' },
  { id: 'other', label: 'Other', icon: 'circle-help' },
];

const article = (
  slug: string,
  category: string,
  title: string,
  body: string,
  icon: string,
  topicLabel: string,
  order: number,
): ContentItem => ({
  _id: `fallback-${slug}`,
  slug,
  section: 'faq',
  title,
  body,
  category,
  order,
  metadata: { icon, topicLabel },
});

/** Shown for a topic only when the CMS has not published any article in that category. */
export const FAQ_FALLBACK: ContentItem[] = [
  article(
    'faq-legal-checks',
    'legal',
    'What legal checks happen before a listing goes live?',
    'Builtglory reviews the title documents and completes a site visit before a home is published. Registration still uses the documents required for your sale.',
    'scale',
    'Legal',
    60,
  ),
  article(
    'faq-legal-retention',
    'legal',
    'Which records are kept if I delete my account?',
    'Your profile and saved homes are removed after a 30-day grace period. Transaction and tax records are kept where the law requires it.',
    'scale',
    'Legal',
    70,
  ),
  article(
    'faq-nri-buy',
    'nri',
    'Can I buy a home while I am outside India?',
    'Yes. Turn on Buying from abroad, browse the listings, and send an enquiry as an NRI. You can buy only, or buy and ask Builtglory to maintain the home.',
    'globe',
    'NRI',
    80,
  ),
  article(
    'faq-nri-video',
    'nri',
    'How do I see a property without travelling?',
    'Open the listing and request an NRI video call. An advisor walks you through the home and answers questions on the call.',
    'globe',
    'NRI',
    90,
  ),
  article(
    'faq-app-search',
    'app',
    'How do I find a home?',
    'Search by locality or project from the home screen, or open a category such as Apartment, Villa, or Plot. Filters cover budget, type, and location.',
    'smartphone',
    'App Usage',
    100,
  ),
  article(
    'faq-app-save',
    'app',
    'How do I save a home or track an enquiry?',
    'Tap the heart on a listing to save it. After you enquire, open your profile to see enquiries, visits, and the buy tracker for that home.',
    'smartphone',
    'App Usage',
    110,
  ),
  article(
    'faq-other-contact',
    'other',
    'How do I reach Builtglory?',
    'Open Customer support from this page to request a callback, email support@builtglory.com, or call +91 8667769670. Office hours are Monday to Saturday, 9:00 AM to 7:00 PM IST.',
    'circle-help',
    'Other',
    120,
  ),
  article(
    'faq-other-missing',
    'other',
    'What if my question is not listed here?',
    'Contact customer support with the property name and the phone number on your account. The team replies by callback, phone, or email.',
    'circle-help',
    'Other',
    130,
  ),
];

export function topicMatches(item: ContentItem, topic: { id: string; label: string }) {
  const cat = (item.category || '').toLowerCase();
  const label = String(item.metadata?.topicLabel || '').toLowerCase();
  return cat === topic.id || label === topic.label.toLowerCase();
}

/** CMS articles win per topic. Topics with none use the built-in articles. */
export function articlesForTopic(items: ContentItem[], topic: { id: string; label: string }) {
  const published = items.filter((item) => topicMatches(item, topic));
  if (published.length) return published;
  return FAQ_FALLBACK.filter((item) => item.category === topic.id);
}
