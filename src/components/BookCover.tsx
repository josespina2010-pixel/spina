import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface BookCoverProps {
  title: string;
  author: string;
  coverUrl: string | null;
  className?: string;
}

export function BookCover({
  title,
  author,
  coverUrl,
  className = 'w-14 h-20',
}: BookCoverProps) {
  const [failed, setFailed] = useState(false);

  if (coverUrl && !failed) {
    return (
      <img
        src={coverUrl}
        alt={`Portada de ${title}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} object-cover rounded border border-stone-200 bg-stone-100 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${className} rounded border border-stone-200 bg-gradient-to-br from-[#F2EDE4] to-[#E6DEC8] flex flex-col justify-between p-2 shrink-0 text-[#1C1917] select-none`}
      aria-label={`Portada tipográfica de ${title}`}
    >
      <BookOpen className="w-3.5 h-3.5 text-[#1B4332]" />
      <div className="overflow-hidden">
        <p className="font-serif text-[10px] leading-tight font-semibold line-clamp-2">
          {title}
        </p>
        <p className="text-[9px] text-stone-600 truncate mt-0.5">{author}</p>
      </div>
    </div>
  );
}
