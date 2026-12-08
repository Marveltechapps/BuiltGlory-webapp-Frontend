import { cx } from '../../lib/format';

const TITLE = 'text-white text-[30px] sm:text-[36px] lg:text-[42px] leading-[1.18] font-extrabold tracking-tight max-w-[760px]';
const TEXT = 'text-white text-[15px] lg:text-[17px] leading-[1.8] mt-6 max-w-[600px]';

/**
 * Organic headline and message, shared by the Home hero slide and the Organic page hero.
 * `headline` / `intro` come from the published Organic page; each falls back to the design pitch when empty.
 */
export function OrganicPitch({ titleClass, textClass, headline, intro }: { titleClass?: string; textClass?: string; headline?: string | null; intro?: string | null }) {
  return (
    <>
      {headline
        ? <h1 className={cx(TITLE, 'whitespace-pre-line', titleClass)} style={{ textShadow: '0 2px 14px rgba(0,0,0,.3)' }}>{headline}</h1>
        : <h1 className={cx(TITLE, titleClass)} style={{ textShadow: '0 2px 14px rgba(0,0,0,.3)' }}>Choose Organic Home.<br />Happy &amp; Healthy Living.<br /><span style={{ color: '#BBF7D0' }}>Physical Wellness &amp; Mind Wellness.</span></h1>}
      {intro
        ? <p className={cx(TEXT, 'whitespace-pre-line', textClass)} style={{ textShadow: '0 1px 8px rgba(0,0,0,.35)' }}>{intro}</p>
        : (
          <p className={cx(TEXT, textClass)} style={{ textShadow: '0 1px 8px rgba(0,0,0,.35)' }}>
            Today&apos;s world is increasingly surrounded by chemicals, toxins, and artificial products, affecting our physical and mental well-being. It&apos;s time for a change.{' '}
            <mark className="rounded px-1.5 py-0.5 font-bold" style={{ background: '#FDE68A', color: '#14532D', textShadow: 'none', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>We Builtglory bring all homes into organic living</mark>, creating a healthier environment for every family.
          </p>
        )}
    </>
  );
}
