import { useEffect, useState } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { authHeaders, session } from '@/lib/api';

/** Browser preview: <img> can't send the token, so fetch the image and show it from a blob URL. */
export function AuthImage({ path, style, label }: { path: string; style?: StyleProp<ImageStyle>; label?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    void (async () => {
      const res = await fetch(`${session.server}${path}`, { headers: await authHeaders() });
      if (!res.ok || !alive) return;
      made = URL.createObjectURL(await res.blob());
      setUrl(made);
    })().catch(() => undefined);
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [path]);
  return <Image style={style} source={url ? { uri: url } : { uri: undefined }} accessibilityLabel={label} />;
}
