import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Location from 'expo-location';
import { useState } from 'react';
import { ApiError } from '@/lib/api';
import { usePunch, type PunchBody } from '@/lib/queries';
import { useFeedback } from '@/components/Feedback';
import { formatTime } from '@/lib/format';

const GPS_FEATURE = 'GPS_ATTENDANCE';

async function currentLocation(precise: boolean): Promise<PunchBody | null> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== 'granted') return null;
  const pos = await Location.getCurrentPositionAsync({ accuracy: precise ? Location.Accuracy.Highest : Location.Accuracy.High });
  return {
    latitude: Number(pos.coords.latitude.toFixed(6)),
    longitude: Number(pos.coords.longitude.toFixed(6)),
    accuracyMeters: pos.coords.accuracy != null ? Math.round(pos.coords.accuracy) : undefined,
  };
}

/** Front-camera photo, shrunk to a small JPEG (the server accepts up to 400 KB). Null when cancelled or not allowed. */
async function takeSelfie(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return null;
  const shot = await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.front, quality: 0.7, allowsEditing: false });
  if (shot.canceled || !shot.assets?.[0]) return null;
  const context = ImageManipulator.manipulate(shot.assets[0].uri);
  context.resize({ width: 480, height: null });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.6, base64: true });
  return saved.base64 ?? null;
}

/** Clock in / out with whatever the company requires (location, selfie), asking for each only when needed. */
export function useClock(features: string[]) {
  const punch = usePunch();
  const { toast } = useFeedback();
  const [step, setStep] = useState<'idle' | 'locating' | 'camera' | 'sending'>('idle');

  const run = async () => {
    let body: PunchBody = {};
    try {
      if (features.includes(GPS_FEATURE)) {
        setStep('locating');
        body = { ...body, ...((await currentLocation(false)) ?? {}) };
      }
      for (let attempt = 0; attempt < 3; attempt++) {
        setStep('sending');
        try {
          const r = await punch.mutateAsync(body);
          toast(`${r.direction === 'In' ? 'Clocked in' : 'Clocked out'} at ${formatTime(r.at)}`);
          return;
        } catch (e) {
          const msg = e instanceof ApiError ? e.message : '';
          if (/photo is needed|photo couldn.t be read/i.test(msg) && !body.selfie) {
            setStep('camera');
            const selfie = await takeSelfie();
            if (!selfie) { toast('A selfie is needed to clock in.', 'error'); return; }
            body = { ...body, selfie };
            continue;
          }
          if (/location is needed/i.test(msg) && body.latitude == null) {
            setStep('locating');
            const loc = await currentLocation(false);
            if (!loc) { toast('Allow location access to clock in.', 'error'); return; }
            body = { ...body, ...loc };
            continue;
          }
          if (/too imprecise/i.test(msg)) {
            setStep('locating');
            const loc = await currentLocation(true);
            if (loc) { body = { ...body, ...loc }; continue; }
          }
          throw e;
        }
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Couldn’t clock in.', 'error');
    } finally {
      setStep('idle');
    }
  };

  return { run, busy: step !== 'idle', step };
}
