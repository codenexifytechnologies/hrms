import { useEffect, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { orgClock } from '@/lib/orgTime';

/**
 * The organization's current time as HH:mm:ss, ticking every second. It owns its own timer and state, so only this one
 * Text re-renders each second, never the card or screen around it. Ticks are aligned to the start of each second.
 */
export function LiveClock({ style }: { style?: StyleProp<TextStyle> }) {
  const [text, setText] = useState(() => orgClock());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setText(orgClock());
      timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    };
    timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Text style={[{ fontVariant: ['tabular-nums'] }, style]} accessibilityRole="timer" accessibilityLabel={`Current time ${text}`}>
      {text}
    </Text>
  );
}
