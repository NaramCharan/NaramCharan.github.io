/**
 * A picture of one of the 3D scenes. Always lazy: where CSS hides it, it is
 * never downloaded. `wide` names the version for tablets, which have a larger
 * layout.
 */
export default function Still({ name, wide, className = "" }: { name: string; wide?: string; className?: string }) {
  return (
    <picture>
      {wide && <source media="(width >= 40rem)" srcSet={`/stills/${wide}.webp`} />}
      <img src={`/stills/${name}.webp`} alt="" loading="lazy" decoding="async" draggable={false} className={className} />
    </picture>
  );
}
