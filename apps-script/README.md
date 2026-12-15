# Intermediario (Google Apps Script)

La app no accede a Drive con la cuenta de cada usuario: todo pasa por este script, que corre
con la cuenta del administrador (dueño de las planillas), verifica quién es el usuario y
aplica los permisos de su perfil (Maestros > Usuarios). Así nadie más necesita tener la
carpeta compartida.

## Instalación (una vez, con la cuenta dueña de las planillas)
1. Entrar a https://script.google.com > **Nuevo proyecto**. Nombre: `Hielo Attilio API`.
2. **Configuración del proyecto** (engranaje) > tildar *Mostrar el archivo de manifiesto "appsscript.json"*.
3. Volver al **Editor**: pegar el contenido de `appsscript.json` y de `Code.gs` (reemplazando todo).
4. **Implementar > Nueva implementación** > tipo **Aplicación web**:
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario**
5. Autorizar los permisos que pide (Sheets, Drive y conexiones externas). Solo hace falta el servicio avanzado "Google Sheets API"; Drive se usa con DriveApp.
6. Copiar la **URL de la aplicación web** (termina en `/exec`) y cargarla en la app (`API_URL`).

## Actualizar el script
Pegar el `Code.gs` nuevo y hacer **Implementar > Gestionar implementaciones > editar (lápiz) >
Versión: Nueva versión > Implementar**. La URL no cambia.

## Permisos por perfil
| Perfil | Ve | Carga |
|---|---|---|
| ADMIN | todo | todo |
| OPERADOR | Productos, Insumos, Clientes, Meses, stock y cierre del mes | movimientos de stock, ventas, compras de bolsas |
| CONTABLE | todo menos Usuarios | gastos y cierre de mes (estadísticas y reparto) |
