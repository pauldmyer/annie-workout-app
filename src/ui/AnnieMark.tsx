/** Annie's logo mark, the sage triangle "A" (public/brand/annie-mark.svg, the one source for every icon too). */
export function AnnieMark({ size = 40, className = '' }: { size?: number; className?: string }) {
  return <img className={'annie-mark ' + className} src="/brand/annie-mark.svg" width={size} height={Math.round((size * 146.7) / 178.52)} alt="" aria-hidden="true" />;
}
