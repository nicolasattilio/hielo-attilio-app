import { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export const C = { azul: '#1F6FB2', celeste: '#E6F4FE', gris: '#667085', borde: '#D0D5DD', rojo: '#B42318', verde: '#067647' };

export function Pantalla({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <ScrollView contentContainerStyle={st.pantalla} keyboardShouldPersistTaps="handled">
      <Text style={st.titulo}>{titulo}</Text>
      {children}
    </ScrollView>
  );
}

export function Campo(p: { label: string; value: string; onChange: (v: string) => void; numero?: boolean; placeholder?: string }) {
  return (
    <View style={st.campo}>
      <Text style={st.label}>{p.label}</Text>
      <TextInput
        style={st.input}
        value={p.value}
        onChangeText={p.onChange}
        placeholder={p.placeholder}
        keyboardType={p.numero ? 'decimal-pad' : 'default'}
      />
    </View>
  );
}

export function Opciones(p: { label: string; opciones: { valor: string; texto?: string }[]; valor: string; onChange: (v: string) => void }) {
  return (
    <View style={st.campo}>
      <Text style={st.label}>{p.label}</Text>
      <View style={st.chips}>
        {p.opciones.map((o) => {
          const sel = o.valor === p.valor;
          return (
            <Pressable key={o.valor} onPress={() => p.onChange(o.valor)} style={[st.chip, sel && st.chipSel]}>
              <Text style={[st.chipTxt, sel && { color: '#fff' }]}>{o.texto ?? o.valor}</Text>
            </Pressable>
          );
        })}
        {p.opciones.length === 0 && <Text style={st.ayuda}>Sin opciones cargadas en Maestros</Text>}
      </View>
    </View>
  );
}

export function Boton(p: { texto: string; onPress: () => void; cargando?: boolean; deshabilitado?: boolean; peligro?: boolean }) {
  const off = p.deshabilitado || p.cargando;
  return (
    <Pressable onPress={p.onPress} disabled={off} style={[st.boton, p.peligro && { backgroundColor: C.rojo }, off && { opacity: 0.5 }]}>
      {p.cargando ? <ActivityIndicator color="#fff" /> : <Text style={st.botonTxt}>{p.texto}</Text>}
    </Pressable>
  );
}

export function Aviso({ tipo, texto }: { tipo: 'ok' | 'error' | 'info'; texto: string }) {
  if (!texto) return null;
  const color = tipo === 'ok' ? C.verde : tipo === 'error' ? C.rojo : C.gris;
  return <Text style={[st.aviso, { color, borderColor: color }]}>{texto}</Text>;
}

export const fmt$ = (v: number) => '$ ' + v.toLocaleString('es-AR', { maximumFractionDigits: 2 });

export const st = StyleSheet.create({
  pantalla: { padding: 16, paddingBottom: 40, gap: 12 },
  titulo: { fontSize: 22, fontWeight: '700', color: C.azul, marginBottom: 4 },
  campo: { gap: 6 },
  label: { fontSize: 13, color: C.gris, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: C.borde, borderRadius: 8, padding: 10, fontSize: 16, backgroundColor: '#fff' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: C.azul, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 12 },
  chipSel: { backgroundColor: C.azul },
  chipTxt: { color: C.azul, fontSize: 14 },
  ayuda: { color: C.gris, fontSize: 13 },
  boton: { backgroundColor: C.azul, padding: 14, borderRadius: 10, alignItems: 'center', marginTop: 4 },
  botonTxt: { color: '#fff', fontSize: 16, fontWeight: '700' },
  aviso: { borderWidth: 1, borderRadius: 8, padding: 10, fontSize: 14 },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 12, borderWidth: 1, borderColor: C.borde, gap: 6 },
  fila: { flexDirection: 'row', justifyContent: 'space-between' },
});
