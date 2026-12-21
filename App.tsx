import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { GOOGLE } from './src/config';
import { GoogleApi } from './src/google';
import { abrirMes, cargarMaestros, PERMISOS, type Maestros, type Mes, type Usuario } from './src/data';
import { Ctx } from './src/ctx';
import { esNativo, ingresarNativo, renovarNativo, salirNativo } from './src/authNativo';
import { Aviso, Boton, C } from './src/ui';
import Inicio from './src/screens/Inicio';
import Stock from './src/screens/Stock';
import Venta from './src/screens/Venta';
import Gasto from './src/screens/Gasto';
import Cierre from './src/screens/Cierre';
import Analisis from './src/screens/Analisis';
import Proveedores from './src/screens/Proveedores';

WebBrowser.maybeCompleteAuthSession();

const TABS = [
  { id: 'inicio', txt: 'Inicio', C: Inicio },
  { id: 'stock', txt: 'Stock', C: Stock },
  { id: 'venta', txt: 'Venta', C: Venta },
  { id: 'gasto', txt: 'Gasto', C: Gasto },
  { id: 'analisis', txt: 'Análisis', C: Analisis },
  { id: 'cierre', txt: 'Cierre', C: Cierre },
  { id: 'proveedores', txt: 'Proveed.', C: Proveedores },
] as const;

export default function App() {
  return (
    <SafeAreaProvider>
      <Contenido />
    </SafeAreaProvider>
  );
}

function Contenido() {
  const [request, response, promptAsync] = Google.useAuthRequest({
    webClientId: GOOGLE.webClientId,
    androidClientId: GOOGLE.androidClientId,
    iosClientId: GOOGLE.iosClientId,
    scopes: GOOGLE.scopes,
  });
  const [token, setToken] = useState<string | null>(null);
  const [usuario, setUsuario] = useState('');
  const [cuenta, setCuenta] = useState<Usuario | null>(null);
  const [maestros, setMaestros] = useState<Maestros | null>(null);
  const [mes, setMes] = useState<Mes | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('inicio');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    if (response?.type === 'success' && response.authentication?.accessToken) {
      setToken(response.authentication.accessToken);
    } else if (response?.type === 'error') {
      setError(response.error?.message ?? 'No se pudo iniciar sesión');
    }
  }, [response]);

  // Android/iOS: si quedó una sesión de Google guardada, entra directo.
  useEffect(() => {
    if (esNativo) renovarNativo().then((t) => { if (t) setToken(t); });
  }, []);

  const ingresar = async () => {
    setError('');
    if (!esNativo) return void promptAsync();
    try {
      const t = await ingresarNativo();
      if (t) setToken(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const api = useMemo(() => (token ? new GoogleApi(token, esNativo ? renovarNativo : undefined) : null), [token]);

  const recargar = useCallback(async (clave?: string) => {
    if (!api || !token) return;
    setCargando(true);
    setError('');
    try {
      // El servidor verifica el token y devuelve el perfil (o un error si no tiene).
      const u = await api.yo();
      setUsuario(u.email);
      const m = await cargarMaestros(api);
      setCuenta(u);
      setMaestros(m);
      setMes(await abrirMes(api, m, clave));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setCargando(false);
  }, [api, token, usuario]);

  useEffect(() => { if (api) recargar(); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps

  // Actualización automática: al cambiar de pestaña y después de guardar se releen los datos.
  const refrescar = useCallback(() => {
    if (!api) return;
    cargarMaestros(api).then(setMaestros).catch(() => { /* se reintenta en el próximo cambio */ });
  }, [api]);
  const cambiarTab = (id: (typeof TABS)[number]['id']) => { setTab(id); refrescar(); };


  if (!token) {
    return (
      <SafeAreaView style={s.centro}>
        <Image source={require('./assets/logo.png')} style={s.logoImg} resizeMode="contain" accessibilityLabel="Attilios, fábrica de hielo" />
        <Text style={s.sub}>Gestión de stock y administración</Text>
        <View style={{ width: '80%' }}>
          <Boton texto="Ingresar con Google" onPress={ingresar} deshabilitado={!esNativo && !request} />
        </View>
        <Aviso tipo="error" texto={error} />
        <StatusBar style="dark" />
      </SafeAreaView>
    );
  }

  const salir = () => { if (esNativo) salirNativo(); setToken(null); setUsuario(''); setCuenta(null); setMaestros(null); setMes(null); setTab('inicio'); };

  if (!maestros || !mes || !api || !cuenta) {
    return (
      <SafeAreaView style={s.centro}>
        <Image source={require('./assets/logo.png')} style={s.logoImg} resizeMode="contain" />
        {cargando ? <ActivityIndicator size="large" color={C.azul} /> : null}
        <Text style={s.sub}>{cargando ? 'Cargando planillas…' : ''}</Text>
        <Aviso tipo="error" texto={error} />
        {!cargando && <Boton texto="Reintentar" onPress={() => recargar()} />}
        {!cargando && <Boton texto="Ingresar con otra cuenta" onPress={salir} />}
      </SafeAreaView>
    );
  }

  const visibles = TABS.filter((t) => PERMISOS[cuenta.perfil].includes(t.id));
  const Actual = (visibles.find((t) => t.id === tab) ?? visibles[0]).C;
  return (
    <Ctx.Provider value={{ api, usuario, perfil: cuenta.perfil, maestros, mes, recargar, refrescar }}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
        <View style={s.barra}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Image source={require('./assets/logo.png')} style={{ width: 34, height: 28 }} resizeMode="contain" />
            <Text style={s.barraTxt}>{cuenta.nombre || usuario} · {cuenta.perfil}</Text>
          </View>
          <Pressable onPress={salir}><Text style={[s.barraTxt, { color: C.azul }]}>Salir</Text></Pressable>
        </View>
        <View style={{ flex: 1, backgroundColor: C.celeste }}>
          <Aviso tipo="error" texto={error} />
          <Actual key={`${tab}-${mes.clave}`} />
        </View>
        <View style={s.tabs}>
          {visibles.map((t) => (
            <Pressable key={t.id} onPress={() => cambiarTab(t.id)} style={s.tab}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[s.tabTxt, tab === t.id && { color: C.azul, fontWeight: '700' }]}>{t.txt}</Text>
            </Pressable>
          ))}
        </View>
        <StatusBar style="dark" />
      </SafeAreaView>
    </Ctx.Provider>
  );
}

const s = StyleSheet.create({
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: C.celeste, padding: 24 },
  logoImg: { width: 260, height: 212 },
  sub: { fontSize: 16, color: C.gris },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderColor: C.borde, backgroundColor: '#fff' },
  tab: { flex: 1, paddingVertical: 14, paddingHorizontal: 2, alignItems: 'center' },
  tabTxt: { fontSize: 12, color: C.gris },
  barra: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: C.borde },
  barraTxt: { fontSize: 13, color: C.gris },
});
