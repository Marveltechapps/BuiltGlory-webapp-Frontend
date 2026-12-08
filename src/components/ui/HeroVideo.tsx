import { reducedMotion } from '../../lib/motion';

/** Muted, looping background video for a hero; `name` is the file in public/img, `poster` its still frame. */
export function HeroVideo({ name, poster }: { name: string; poster: string }) {
  return <video ref={(el) => { if (el && reducedMotion()) el.pause(); }} src={`/img/${name}.mp4`} poster={`/img/${poster}.jpg`} autoPlay muted loop playsInline aria-hidden="true" className="absolute inset-0 w-full h-full object-cover"></video>;
}
