import { useState } from 'react';
import { Feather } from 'lucide-react';

interface EditorialImageProps {
  src: string;
  alt: string;
  caption?: string;
  className?: string;
  aspectClass?: string;
}

export function EditorialImage({
  src,
  alt,
  caption,
  className = '',
  aspectClass = 'aspect-[16/9]',
}: EditorialImageProps) {
  const [hasError, setHasError] = useState(false);

  return (
    <figure className={`overflow-hidden ${className}`}>
      <div className={`relative w-full overflow-hidden rounded-lg bg-[#EAE7DF] ${aspectClass}`}>
        {!hasError ? (
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setHasError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#EDEAE2] via-[#E4E2D8] to-[#D8DFD9] px-6 text-center text-[#4F5B54]">
            <Feather className="mb-3 h-7 w-7 opacity-60" strokeWidth={1.5} />
            <p className="font-serif text-sm text-[#35403A]">{alt}</p>
          </div>
        )}
      </div>
      {caption && (
        <figcaption className="mt-2.5 text-xs text-[#61605A] leading-relaxed">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
