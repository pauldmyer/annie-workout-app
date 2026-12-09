/** Annie's logo mark, the triangle of her official logo (public/brand/annie-mark.svg, the one source for every icon too). */
export function AnnieMark({ size = 40, className = '' }: { size?: number; className?: string }) {
  return <img className={'annie-mark ' + className} src="/brand/annie-mark.svg" width={size} height={Math.round((size * 183.89) / 224.65)} alt="" aria-hidden="true" />;
}

/**
 * Annie's official logo (brand/official/, Dec 8 2026): `stacked` (triangle over "Annie / eats and
 * exercises", the sign-in) or side by side (headers). Dark mode swaps in cream lettering, like the
 * footer of her website: both are in the page and CSS shows the one for the theme (html[data-theme]).
 */
export function AnnieLogo({ stacked, height, className = '' }: { stacked?: boolean; height: number; className?: string }) {
  const [file, w, h] = stacked ? ['annie-logo-vert', 343.58, 354.61] : ['annie-logo-hrztl', 426.18, 118.1];
  const width = Math.round((height * w) / h);
  return (
    <span className={'annie-logo ' + className} role="img" aria-label="Annie eats and exercises">
      <img className="logo-light" src={`/brand/${file}.svg`} width={width} height={height} alt="" />
      <img className="logo-dark" src={`/brand/${file}-dark.svg`} width={width} height={height} alt="" />
    </span>
  );
}
