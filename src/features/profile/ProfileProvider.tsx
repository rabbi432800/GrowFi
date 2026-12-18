import AsyncStorage from '@react-native-async-storage/async-storage';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { getPendingResultAsync, launchImageLibraryAsync } from 'expo-image-picker';
import type { ImagePickerAsset } from 'expo-image-picker';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { Platform } from 'react-native';

import { storageKeys, writeAppStorage } from '../appStorage';

type ImageKind = 'photo' | 'cover';
const imageKeys = { photo: storageKeys.profilePhoto, cover: storageKeys.dashboardCover };

async function storeImage(kind: ImageKind, { uri, width, height }: ImagePickerAsset) {
  if (width < 1 || height < 1) throw new Error('Missing image dimensions');

  const ratio = kind === 'cover' ? 2.2 : 1;
  const cropWidth = Math.max(1, Math.min(width, Math.floor(height * ratio)));
  const cropHeight = Math.max(1, Math.min(height, Math.floor(width / ratio)));
  const maxWidth = kind === 'cover' ? 1200 : 512;
  const context = ImageManipulator.manipulate(uri);
  context.crop({
    originX: Math.floor((width - cropWidth) / 2),
    originY: Math.floor((height - cropHeight) / 2),
    width: cropWidth,
    height: cropHeight,
  });
  if (cropWidth > maxWidth) context.resize({ width: maxWidth });

  const image = await context.renderAsync();
  const { base64 } = await image.saveAsync({ base64: true, compress: 0.8, format: SaveFormat.JPEG });
  if (!base64) throw new Error('Missing encoded image');

  const source = `data:image/jpeg;base64,${base64}`;
  await AsyncStorage.setItem(imageKeys[kind], source);
  return source;
}

type ProfileContextValue = {
  name: string | null;
  images: Record<ImageKind, string | null>;
  loadFailed: boolean;
  busyImage: ImageKind | null;
  imageError: ImageKind | null;
  retry: () => void;
  saveName: (name: string) => Promise<void>;
  chooseImage: (kind: ImageKind) => Promise<void>;
  removeImage: (kind: ImageKind) => Promise<void>;
  clearProfile: () => void;
};

const ProfileContext = createContext<ProfileContextValue | null>(null);
const emptyImages = { photo: null, cover: null };

export function ProfileProvider({ children }: PropsWithChildren) {
  const [name, setName] = useState<string | null>(null);
  const [images, setImages] = useState<Record<ImageKind, string | null>>(emptyImages);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busyImage, setBusyImage] = useState<ImageKind | null>(null);
  const [imageError, setImageError] = useState<ImageKind | null>(null);
  const picking = useRef(false);
  const writingImage = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    let active = true;
    AsyncStorage.multiGet([storageKeys.profileName, imageKeys.photo, imageKeys.cover, storageKeys.pendingProfileImage])
      .then(async ([[, storedName], [, photo], [, cover], [, pendingKind]]) => {
        const restored = { photo, cover };
        if (Platform.OS === 'android') {
          const kind = pendingKind === 'cover' ? 'cover' : 'photo';
          try {
            const pending = await getPendingResultAsync();
            if (!active) return;
            if (pending && 'code' in pending) throw new Error(pending.message);
            if (pending && !pending.canceled) restored[kind] = await writeAppStorage(() => storeImage(kind, pending.assets[0]));
          } catch {
            if (active) setImageError(kind);
          }
          if (pendingKind && active) await writeAppStorage(() => AsyncStorage.removeItem(storageKeys.pendingProfileImage));
        }

        if (active) {
          setName(storedName ?? '');
          setImages(restored);
        }
      }).catch(() => {
        if (active) setLoadFailed(true);
      });
    return () => { active = false; };
  }, [loadAttempt]);

  async function updateImage(kind: ImageKind, update: () => Promise<string | null>) {
    if (writingImage.current) return;
    writingImage.current = true;
    setBusyImage(kind);
    setImageError(null);
    try {
      const value = await writeAppStorage(update);
      setImages((current) => ({ ...current, [kind]: value }));
    } catch {
      setImageError(kind);
    } finally {
      writingImage.current = false;
      setBusyImage(null);
    }
  }

  async function chooseImage(kind: ImageKind) {
    if (name === null || picking.current || writingImage.current) return;

    const request = generation.current;
    picking.current = Platform.OS !== 'web';
    setImageError(null);
    try {
      if (Platform.OS === 'android') {
        await writeAppStorage(() => AsyncStorage.setItem(storageKeys.pendingProfileImage, kind));
      }
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (!result.canceled && request === generation.current) {
        await updateImage(kind, () => storeImage(kind, result.assets[0]));
      }
    } catch {
      if (request === generation.current) setImageError(kind);
    } finally {
      picking.current = false;
      if (Platform.OS === 'android' && request === generation.current) {
        await writeAppStorage(() => AsyncStorage.removeItem(storageKeys.pendingProfileImage)).catch(() => undefined);
      }
    }
  }

  function removeImage(kind: ImageKind) {
    return updateImage(kind, async () => {
      await AsyncStorage.removeItem(imageKeys[kind]);
      return null;
    });
  }

  async function saveName(next: string) {
    await writeAppStorage(() => AsyncStorage.setItem(storageKeys.profileName, next));
    setName(next);
  }

  function clearProfile() {
    generation.current += 1;
    setName('');
    setImages(emptyImages);
    setLoadFailed(false);
    setImageError(null);
  }

  return (
    <ProfileContext.Provider value={{
      name, images, loadFailed, busyImage, imageError, chooseImage, removeImage, saveName, clearProfile,
      retry: () => { setLoadFailed(false); setLoadAttempt((attempt) => attempt + 1); },
    }}>
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const profile = useContext(ProfileContext);
  if (!profile) throw new Error('ProfileProvider is required');
  return profile;
}
