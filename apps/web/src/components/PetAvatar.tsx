import { useEffect, useState } from 'react';
import { apiFetchBlob } from '../shared/api-client.js';
import { IconPaw } from './Icons.js';

export function PetAvatar({
  petId,
  photoKey,
  name,
  size = 44,
}: {
  petId: string;
  photoKey?: string;
  name: string;
  size?: number;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!photoKey) {
      setSrc(null);
      return;
    }
    apiFetchBlob(`/api/veterinary/pets/${petId}/photo`)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [petId, photoKey]);

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        style={{
          width: size,
          height: size,
          borderRadius: 10,
          objectFit: 'cover',
          border: '1px solid var(--border)',
          flexShrink: 0,
        }}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: 10,
        background: 'var(--primary-soft)',
        color: 'var(--primary-hover)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <IconPaw size={Math.round(size * 0.5)} />
    </div>
  );
}
