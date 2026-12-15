import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { GOOGLE } from './src/config';
import { GoogleApi } from './src/google';
import { abrirMes, cargarMaestros, perfilDe, PERMISOS, type Maestros, type Mes, type Usuario } from './src/data';
import { Ctx } from './src/ctx';
import { Aviso, Boton, C } from './src/ui';
import Inicio from './src/screens/Inicio';
import Stock from './src/screens/Stock';
import Venta from './src/screens/Venta';
import Gasto from './src/screens/Gasto';
import Cobro from './src/screens/Cobro';
import Cierre from './src/screens/Cierre';
import Analisis from './src/screens/Analisis';

WebBrowser.maybeCompleteAuthSession();

const TABS = [
  { id: 'inicio', txt: 'Inicio', C: Inicio },
  { id: 'stock', txt: 'Stock', C: Stock },
  { id: 'venta', txt: 'Venta', C: Venta },
  { id: 'gasto', txt: 'Gasto', C: Gasto },
  { id: 'cobro', txt: 'Cobro', C: Cobro },
  { id: 'analisis', txt: 'Análisis', C: Analisis },
  { id: 'cierre', txt: 'Cierre', C: Cierre },
] as const;

export default function App() {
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

  const api = useMemo(() => (token ? new GoogleApi(token) : null), [token]);

  const recargar = useCallback(async (clave?: string) => {
    if (!api || !token) return;
    setCargando(true);
    setError('');
    try {
      let email = usuario;
      if (!email) {
        const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } });
        const u = await r.json();
        email = u.email ?? '';
        setUsuario(email);
      }
      let m: Maestros;
      try {
        m = await cargarMaestros(api);
      } catch (e) {
        if (String(e).includes('403')) throw new Error(`La cuenta ${email} no tiene acceso a las planillas. Pedile al administrador que te comparta la carpeta de Drive.`);
        throw e;
      }
      const u = perfilDe(m, email);
      if (!u) throw new Error(`La cuenta ${email} no tiene un perfil asignado. Pedile al administrador que la agregue en Maestros > Usuarios.`);
      setCuenta(u);
      setMaestros(m);
      setMes(await abrirMes(api, m, clave));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setCargando(false);
  }, [api, token, usuario]);

  useEffect(() => { if (api) recargar(); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!token) {
    return (
      <SafeAreaView style={s.centro}>
        <Text style={s.logo}>🧊 Hielo Attilio</Text>
        <Text style={s.sub}>Gestión de stock y administración</Text>
        <View style={{ width: '80%' }}>
          <Boton texto="Ingresar con Google" onPress={() => promptAsync()} deshabilitado={!request} />
        </View>
        <Aviso tipo="error" texto={error} />
        <StatusBar style="dark" />
      </SafeAreaView>
    );
  }

  const salir = () => { setToken(null); setUsuario(''); setCuenta(null); setMaestros(null); setMes(null); setTab('inicio'); };

  if (!maestros || !mes || !api || !cuenta) {
    return (
      <SafeAreaView style={s.centro}>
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
    <Ctx.Provider value={{ api, usuario, perfil: cuenta.perfil, maestros, mes, recargar }}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.celeste }}>
        <View style={s.barra}>
          <Text style={s.barraTxt}>{cuenta.nombre || usuario} · {cuenta.perfil}</Text>
          <Pressable onPress={salir}><Text style={[s.barraTxt, { color: C.azul }]}>Salir</Text></Pressable>
        </View>
        <View style={{ flex: 1 }}>
          <Aviso tipo="error" texto={error} />
          <Actual key={`${tab}-${mes.clave}`} />
        </View>
        <View style={s.tabs}>
          {visibles.map((t) => (
            <Pressable key={t.id} onPress={() => setTab(t.id)} style={s.tab}>
              <Text style={[s.tabTxt, tab === t.id && { color: C.azul, fontWeight: '700' }]}>{t.txt}</Text>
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
  logo: { fontSize: 32, fontWeight: '800', color: C.azul },
  sub: { fontSize: 16, color: C.gris },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderColor: C.borde, backgroundColor: '#fff' },
  tab: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  tabTxt: { fontSize: 13, color: C.gris },
  barra: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: C.borde },
  barraTxt: { fontSize: 13, color: C.gris },
});
