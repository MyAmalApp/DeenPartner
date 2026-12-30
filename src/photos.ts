import { useEffect, useState } from 'react';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { rpc } from './api';

// A square picture from the gallery, made small enough to keep in the database (about 8 KB).
export async function pickPhoto(): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (picked.canceled) return null;
  const { uri, width, height } = picked.assets[0];
  // Browsers have no crop step, so the middle square is cut here.
  const side = Math.min(width, height);
  const image = await ImageManipulator.manipulate(uri)
    .crop({ originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side })
    .resize({ width: 160, height: 160 }).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  return `data:image/jpeg;base64,${saved.base64}`;
}

// Photos of these people. The database only sends friends and group members.
export function usePhotos(ids: string[]) {
  const [map, setMap] = useState<Record<string, string>>({});
  const key = ids.join(',');
  useEffect(() => {
    if (!key) return;
    let live = true;
    rpc<{ user_id: string; photo: string }[]>('photos', { p_ids: key.split(',') })
      .then(rows => { if (live) setMap(Object.fromEntries(rows.map(r => [r.user_id, r.photo]))); }, () => {});
    return () => { live = false; };
  }, [key]);
  return map;
}
