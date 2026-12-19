import { RankDefinition } from '../../core/types/user';

interface RankBadgeProps {
  rank: RankDefinition;
}

export function RankBadge({ rank }: RankBadgeProps) {
  return (
    <span
      style={{
        borderColor: `${rank.accentColor}55`,
        backgroundColor: `${rank.accentColor}18`,
        color: rank.accentColor
      }}
      className="relative inline-flex items-center gap-1.5 overflow-hidden rounded-lg border px-2.5 py-1 text-xs font-semibold tracking-wide"
    >
      <span
        style={{ backgroundColor: rank.accentColor }}
        className="h-1.5 w-1.5 rounded-full"
      />
      {rank.label}
      {rank.tier === 1 && (
        <span className="shimmer-bar pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
      )}
    </span>
  );
}
