import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { hieloBajo, leerResumen, plasticosBajos, type Resumen } from '../data';
import { useApp } from '../ctx';
import { Aviso, Boton, C, Pantalla, fmt$, st } from '../ui';

export default function Inicio() {
  const { api, mes, maestros, perfil } = useApp();
  const [r, setR] = useState<Resumen | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try { setR(await leerResumen(api, mes)); } catch (e) { setError(String(e)); }
    setCargando(false);
  }, [api, mes]);
  useEffect(() => { cargar(); }, [cargar]);

  const nombre = (c: string) => {
    const p = maestros.productos.find((x) => x.codigo === c);
    const i = maestros.insumos.find((x) => x.codigo === c);
    return p ? `${p.nombre} ${p.presentacion}` : i ? i.nombre : c;
  };
  const esPlastico = (c: string) => maestros.insumos.some((i) => i.codigo === c);
  const minimo = (c: string) =>
    maestros.productos.find((p) => p.codigo === c)?.stockMinimo ?? maestros.insumos.find((i) => i.codigo === c)?.stockMinimo ?? 0;
  const bajos = r ? plasticosBajos(maestros, r.stock) : [];
  const hieloPoco = r ? hieloBajo(maestros, r.stock) : [];
  const lista = (filas: Resumen['stock'], titulo: string) => (
    <View style={st.card}>
      <Text style={{ fontWeight: '700' }}>{titulo}</Text>
      {filas.map((f) => {
        const min = minimo(f.codigo);
        const bajo = min > 0 && f.final <= min;
        return (
          <View key={f.codigo} style={st.fila}>
            <Text>{nombre(f.codigo)}</Text>
            <Text style={{ fontWeight: '700', color: bajo ? C.rojo : '#000' }}>{f.final}{bajo ? ' (bajo)' : ''}</Text>
          </View>
        );
      })}
    </View>
  );

  return (
    <Pantalla titulo={`Mes ${mes.clave} · ${mes.estado}`}>
      <Aviso tipo="error" texto={error} />
      {r && (
        <>
          {hieloPoco.length > 0 && (
            <Aviso tipo="error" texto={`⚠️ Quedan pocas bolsas de hielo: ${hieloPoco.map((p) => `${p.nombre} ${p.presentacion} (${p.stock}, mínimo ${p.stockMinimo})`).join(', ')}. Hay que producir.`} />
          )}
          {bajos.length > 0 && (
            <Aviso tipo="error" texto={`⚠️ Quedan pocas bolsas plásticas: ${bajos.map((b) => `${b.nombre} (${b.stock}, mínimo ${b.stockMinimo})`).join(', ')}. Hay que comprar.`} />
          )}
          {lista(r.stock.filter((f) => !esPlastico(f.codigo)), 'Stock de hielo')}
          {lista(r.stock.filter((f) => esPlastico(f.codigo)), 'Bolsas plásticas vacías')}
          {perfil !== 'OPERADOR' && (
            <View style={st.card}>
              <Text style={{ fontWeight: '700' }}>Resultado del mes</Text>
              <View style={st.fila}><Text>Ventas</Text><Text>{fmt$(r.ventas)}</Text></View>
              <View style={st.fila}><Text>Gastos</Text><Text>{fmt$(r.gastos)}</Text></View>
              <View style={st.fila}><Text style={{ fontWeight: '700' }}>Resultado</Text><Text style={{ fontWeight: '700', color: r.resultado < 0 ? C.rojo : C.verde }}>{fmt$(r.resultado)}</Text></View>
            </View>
          )}
        </>
      )}
      <Boton texto="Actualizar" onPress={cargar} cargando={cargando} />
    </Pantalla>
  );
}
