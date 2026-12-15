import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { guardarProveedor, leerProveedores, type Proveedor } from '../data';
import { accion, useApp } from '../ctx';
import { Aviso, Boton, C, Campo, Pantalla, st } from '../ui';

const VACIO = { nombre: '', rubro: '', cuit: '', telefono: '' };

/** ABM de proveedores (Contable y Admin). Los activos aparecen en Venta para elegir a quién se vendió. */
export default function Proveedores() {
  const { api, recargar } = useApp();
  const [lista, setLista] = useState<Proveedor[]>([]);
  const [editando, setEditando] = useState<Proveedor | null>(null);
  const [f, setF] = useState(VACIO);
  const [verInactivos, setVerInactivos] = useState(false);
  const [e, setE] = useState({ cargando: false, ok: '', error: '' });

  const cargar = () => accion(setE, async () => { setLista(await leerProveedores(api)); return ''; });
  useEffect(() => { cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const editar = (p: Proveedor | null) => {
    setEditando(p);
    setF(p ? { nombre: p.nombre, rubro: p.rubro, cuit: p.cuit, telefono: p.telefono } : VACIO);
    setE({ cargando: false, ok: '', error: '' });
  };

  const guardar = (activo = editando?.activo ?? true) => accion(setE, async () => {
    await guardarProveedor(api, { ...f, activo, fila: editando?.fila, codigo: editando?.codigo }, lista);
    const msg = !editando ? `Proveedor "${f.nombre.trim()}" agregado`
      : activo !== editando.activo ? `"${editando.nombre}" ${activo ? 'reactivado' : 'dado de baja'}`
        : `"${f.nombre.trim()}" actualizado`;
    editar(null);
    setLista(await leerProveedores(api));
    recargar(); // actualiza la lista que ve Venta
    return msg;
  });

  const visibles = lista.filter((p) => verInactivos || p.activo);

  return (
    <Pantalla titulo="Proveedores">
      <View style={st.card}>
        <Text style={{ fontWeight: '700' }}>{editando ? `Editar ${editando.codigo}` : 'Nuevo proveedor'}</Text>
        <Campo label="Nombre" value={f.nombre} onChange={(v) => setF({ ...f, nombre: v })} />
        <Campo label="Rubro (opcional)" value={f.rubro} onChange={(v) => setF({ ...f, rubro: v })} />
        <Campo label="CUIT (opcional)" value={f.cuit} onChange={(v) => setF({ ...f, cuit: v })} />
        <Campo label="Teléfono (opcional)" value={f.telefono} onChange={(v) => setF({ ...f, telefono: v })} />
        <Boton texto={editando ? 'Guardar cambios' : 'Agregar proveedor'} onPress={() => guardar()} cargando={e.cargando} />
        {editando && (
          <>
            <Boton texto={editando.activo ? 'Dar de baja' : 'Reactivar'} onPress={() => guardar(!editando.activo)} cargando={e.cargando} />
            <Boton texto="Cancelar" onPress={() => editar(null)} />
          </>
        )}
      </View>
      <Aviso tipo="ok" texto={e.ok} />
      <Aviso tipo="error" texto={e.error} />
      <View style={st.card}>
        <View style={st.fila}>
          <Text style={{ fontWeight: '700' }}>Lista ({visibles.length})</Text>
          <Pressable onPress={() => setVerInactivos(!verInactivos)}>
            <Text style={{ color: C.azul }}>{verInactivos ? 'Ocultar dados de baja' : 'Ver dados de baja'}</Text>
          </Pressable>
        </View>
        {visibles.length === 0 && <Text>Todavía no hay proveedores cargados.</Text>}
        {visibles.map((p) => (
          <Pressable key={p.fila} onPress={() => editar(p)} style={[st.fila, { paddingVertical: 6 }]}>
            <Text style={{ color: p.activo ? '#000' : C.gris, flex: 1 }}>
              {p.nombre}{p.rubro ? ` · ${p.rubro}` : ''}{p.activo ? '' : ' (baja)'}
            </Text>
            <Text style={{ color: C.azul }}>Editar</Text>
          </Pressable>
        ))}
      </View>
    </Pantalla>
  );
}
