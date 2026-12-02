import * as ImagePicker from 'expo-image-picker';
import { ActionSheetIOS, Alert, Linking, Platform } from 'react-native';
import type { Dict } from '../i18n';

export type PickedPhoto = { uri: string; width: number; height: number };
export type PhotoSource = 'camera' | 'library';

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  // Kırpma ekranı yok: maskeleme önizlemesi zaten son kontrolü yapıyor.
  allowsEditing: false,
  allowsMultipleSelection: false,
  // EXIF'i JS tarafına hiç almıyoruz; dosyadaki EXIF de yeniden kodlamada atılır.
  exif: false,
  quality: 1,
  // iPhone'daki HEIC fotoğraflar JPEG olarak gelsin.
  preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

/** Kamera ya da galeriden tek fotoğraf alır. İzin verilmezse kullanıcıyı Ayarlar'a yönlendirir. */
export async function pickPhoto(source: PhotoSource, t: Dict): Promise<PickedPhoto | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      deniedAlert(t.photo.cameraDenied, t);
      return null;
    }
  } else if (Platform.OS === 'android') {
    // iOS 14+ ve Android 13+ seçicileri izin istemez; eski Android sürümlerinde gerekir.
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted && !perm.canAskAgain) {
      deniedAlert(t.photo.libraryDenied, t);
      return null;
    }
  }
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(OPTIONS) : await ImagePicker.launchImageLibraryAsync(OPTIONS);
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, width: asset.width, height: asset.height } : null;
}

function deniedAlert(message: string, t: Dict) {
  Alert.alert(message, undefined, [
    { text: t.common.cancel, style: 'cancel' },
    { text: t.photo.openSettings, onPress: () => Linking.openSettings() },
  ]);
}

/** Kamera / galeri seçimi: iOS'ta yerel eylem listesi, Android'de uyarı kutusu. */
export function askPhotoSource(t: Dict, onPick: (s: PhotoSource) => void) {
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t.photo.sourceTitle, options: [t.photo.camera, t.photo.library, t.common.cancel], cancelButtonIndex: 2 },
      (i) => {
        // Eylem listesi kapanma animasyonu bitmeden açılan seçici iOS'ta hiç görünmez.
        const pick = i === 0 ? 'camera' : i === 1 ? 'library' : null;
        if (pick) setTimeout(() => onPick(pick), 400);
      },
    );
    return;
  }
  Alert.alert(t.photo.sourceTitle, undefined, [
    { text: t.photo.camera, onPress: () => onPick('camera') },
    { text: t.photo.library, onPress: () => onPick('library') },
    { text: t.common.cancel, style: 'cancel' },
  ]);
}
