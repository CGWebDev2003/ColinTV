import { useState, type ReactElement } from 'react';
import { logoUrl } from '../../../shared/logo';
import styles from './ChannelLogo.module.css';

export interface ChannelLogoProps {
  name: string;
  logo: string;
  size?: 'sm' | 'md' | 'lg';
}

const PIXELS = { sm: 40, md: 56, lg: 96 } as const;

function initials(name: string): string {
  const words = name.replace(/[([].*?[)\]]/g, '').trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}` : (words[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

/** Sender-Logo aus dem lokalen Cache mit Monogramm-Fallback. */
export function ChannelLogo({ name, logo, size = 'md' }: ChannelLogoProps): ReactElement {
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const src = logoUrl(logo);
  const showImage = src !== '' && failedFor !== src;
  return (
    <span className={`${styles.logo} ${styles[size]}`}>
      {showImage ? (
        <img
          className={styles.image}
          src={src}
          alt=""
          width={PIXELS[size]}
          height={PIXELS[size]}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailedFor(src)}
        />
      ) : (
        <span className={styles.monogram} aria-hidden="true">
          {initials(name)}
        </span>
      )}
    </span>
  );
}
