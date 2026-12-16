# Base de datos compartida en Google Sheets

Con esto el PC y los celulares usan **la misma información** (ventas, turnos, empleados, menú) guardada en una hoja de Google Sheets de tu cuenta.

## 1. Crear la hoja y pegar el script (una sola vez)

1. Entra a https://sheets.new con tu cuenta de Google y ponle de nombre **Caja Buen Café**.
2. Menú **Extensiones → Apps Script**.
3. Borra lo que aparece y pega todo el contenido de `Codigo.gs`.
4. En la línea `const CLAVE = "CAMBIA_ESTA_CLAVE";` pon una clave tuya (letras y números, sin espacios). Guarda (💾).
5. Arriba, elige la función **prepararHoja** y pulsa **Ejecutar**. Google pedirá permisos: *Revisar permisos* → tu cuenta → *Configuración avanzada* → *Ir a … (no seguro)* → *Permitir*. (Es tu propio script; el aviso sale porque Google no lo ha revisado.)

## 2. Publicarlo

1. **Implementar → Nueva implementación**.
2. En el engranaje elige **Aplicación web**.
3. *Ejecutar como*: **Yo**. *Quién tiene acceso*: **Cualquier usuario**.
4. **Implementar** y copia la **URL de la aplicación web** (termina en `/exec`).

## 3. Conectar la caja

1. Abre la caja en el PC → botón **☁️ Conectar con Google Sheets** (abajo a la izquierda).
2. Pega la URL del paso anterior y escribe la clave. Las ventas que ya tenías en ese equipo se suben a la hoja.
3. En **Ajustes** aparece el **link para conectar otro equipo**: ábrelo en cada celular u otro PC y quedan conectados solos.

## Bueno saber

- La pestaña oculta `_sistema` guarda los datos completos de la caja (incluidas las contraseñas cifradas de los empleados). No la edites ni compartas la hoja con nadie más.
- Las pestañas **Ventas**, **Detalle**, **Turnos**, **Menú** y **Empleados** se reescriben solas en cada guardado: úsalas para consultar, filtrar o hacer tablas dinámicas en *otra* pestaña, pero no escribas en ellas.
- Si cambias el código del script, publica con **Implementar → Administrar implementaciones → editar → Nueva versión** para conservar la misma URL.
