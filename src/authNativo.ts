// Login de Google nativo para Android e iOS (@react-native-google-signin).
// En web se sigue usando expo-auth-session (ver App.tsx).
// Devuelve el idToken: el Apps Script lo valida contra el Client ID web (aud),
// así funciona igual sin importar si el login vino de Android, iOS o web.
import { Platform } from 'react-native';
import { GOOGLE } from './config';

export const esNativo = Platform.OS === 'android' || Platform.OS === 'ios';

type GS = typeof import('@react-native-google-signin/google-signin');
let lib: GS | null = null;
function gs(): GS {
  if (!lib) {
    // Carga diferida: el módulo nativo no existe en web.
    lib = require('@react-native-google-signin/google-signin') as GS;
    lib.GoogleSignin.configure({
      webClientId: GOOGLE.webClientId,
      iosClientId: GOOGLE.iosClientId || undefined,
    });
  }
  return lib;
}

/** Abre el selector de cuentas de Google y devuelve el idToken (o null si se canceló). */
export async function ingresarNativo(): Promise<string | null> {
  const { GoogleSignin, isSuccessResponse } = gs();
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const r = await GoogleSignin.signIn();
  if (!isSuccessResponse(r)) return null;
  if (!r.data.idToken) throw new Error('Google no devolvió el token. Revisá el Client ID web en src/config.ts');
  return r.data.idToken;
}

/** Recupera la sesión guardada sin mostrar nada (token renovado), o null si no hay. */
export async function renovarNativo(): Promise<string | null> {
  try {
    const r = await gs().GoogleSignin.signInSilently();
    return r.type === 'success' ? r.data.idToken : null;
  } catch {
    return null;
  }
}

export async function salirNativo() {
  try { await gs().GoogleSignin.signOut(); } catch { /* sin sesión */ }
}
