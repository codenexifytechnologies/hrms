import { useEffect, useState } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { authHeaders, session } from '@/lib/api';

/** An image from the API that needs the user's token (clock-in photos). Native images send the header themselves. */
export function AuthImage({ path, style, label }: { path: string; style?: StyleProp<ImageStyle>; label?: string }) {
  const [headers, setHeaders] = useState<Record<string, string> | null>(null);
  useEffect(() => { let alive = true; void authHeaders().then((h) => alive && setHeaders(h)); return () => { alive = false; }; }, [path]);
  if (!headers) return <Image style={style} source={{ uri: undefined }} accessibilityLabel={label} />;
  return <Image style={style} source={{ uri: `${session.server}${path}`, headers, cache: 'reload' }} accessibilityLabel={label} />;
}
