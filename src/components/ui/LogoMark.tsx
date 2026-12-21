/** The CineClash app mark: a clapperboard with a play button. Same artwork as public/logo.svg and the favicon. */
export function LogoMark({ size = 96, className = '' }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo.svg" width={size} height={size} alt="CineClash logo" draggable={false} className={className} style={{ filter: 'drop-shadow(0 8px 0 rgba(27,17,64,.35))' }} />
  );
}
