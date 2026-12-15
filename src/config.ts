// Configuración de la app. Completar los Client ID de Google (ver README.md).
export const GOOGLE = {
  webClientId:
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ??
    '146856557979-8n2gjs7bsvb3fj7ina6gestbr7qm936a.apps.googleusercontent.com',
  androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? '',
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',
  // Solo identidad: el acceso a las planillas lo hace el Apps Script con la cuenta del administrador.
  scopes: ['openid', 'email', 'profile'],
};

// URL del Apps Script publicado como aplicación web (ver apps-script/README.md).
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  'https://script.google.com/macros/s/AKfycbwY5ljSUfiw-hgE1uPehvoiqw-tsNHg0JoVy4XSYPpWq2V1-l3F0Y0tSRvHmP_xbS3Erw/exec';

// Planillas en el Drive de la empresa.
export const DRIVE = {
  rootFolderId: '1OxVobZo3eKYggLJIUXKkxt8IANZH2EsG', // "Hielo Attilio - Gestión"
  maestrosId: '1qo8FA6TzC8gND-_QpkeDj2SjBmm2POsonlxXC65rPVQ', // "Maestros"
};

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
