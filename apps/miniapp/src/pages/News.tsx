import { tashkentTime, type NewsPost } from '@pizza-lab/shared';
import { useEffect, useState } from 'react';
import { Empty, Header, Skeleton } from '../components/ui';
import { api } from '../lib/api';
export default function News() {
  const [posts, set] = useState<NewsPost[] | null>(null), [error, setError] = useState('');
  useEffect(() => { api<NewsPost[]>('/news').then(set, (e) => setError(e.message)); }, []);
  return (
    <div className="page" style={{ paddingBottom: 'calc(var(--nav) + 20px)' }}><Header title="Yangiliklar" />
      {error ? <Empty title="Yuklanmadi" text={error} /> : !posts ? <Skeleton /> : !posts.length ? <Empty title="Hozircha yangilik yo‘q" text="Aksiyalar va yangi pizzalar shu yerda chiqadi." />
        : <div className="space-y-3.5 px-4 pt-3">{posts.map((p, i) => (
            <article key={p.id} className="rise overflow-hidden rounded-3xl bg-dough/93" style={{ animationDelay: `${Math.min(i, 5) * 60}ms` }}>
              {p.image_url && <img src={p.image_url} alt="" loading="lazy" className="aspect-[16/8.4] w-full object-cover object-right" />}
              <div className="p-4"><h2 className="font-display text-[17px] leading-snug font-semibold text-balance">{p.title_uz}</h2><time className="mt-1 block text-[13px] text-ash">{tashkentTime(p.created_at).day}</time>{p.body_uz && <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-line">{p.body_uz}</p>}</div>
            </article>))}</div>}
    </div>
  );
}
