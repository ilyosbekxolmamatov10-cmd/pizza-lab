import { Star } from 'lucide-react';
export const Stars = ({ value, size = 18 }: { value: number; size?: number }) => (
  <span role="img" aria-label={`5 dan ${value}`} className="inline-flex gap-0.5">{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} strokeWidth={1.8} className={n <= Math.round(value) ? 'fill-gold text-gold' : 'text-ash'} />)}</span>
);
