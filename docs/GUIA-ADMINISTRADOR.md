# Guía de administración

Todo se hace desde el navegador del celular.

## Entrar

Abre `tu-sitio/admin` y escribe tu correo y contraseña. En Chrome: menú ⋮ → **Agregar a la pantalla principal** para tenerlo como un acceso directo. Si olvidas la contraseña, escribe tu correo y toca la opción de recuperarla. En un celular prestado, toca **Salir** al terminar.

<img src="capturas/movil-panel.jpg" width="260" alt="Lista de entradas en el panel"> <img src="capturas/movil-editor.jpg" width="260" alt="Editor de entradas">

## Escribir una entrada

1. **Entradas → Nueva entrada**.
2. Escribe el título y el contenido. La barra da negrita (N), cursiva (K), títulos, listas, enlaces e imágenes; deslízala hacia los lados para ver todo.
3. Elige categoría, imagen de portada y, si quieres, etiquetas separadas por comas.
4. **Vista previa** para revisarla.
5. **Guardar borrador** si no está lista (nadie más la ve) o **Publicar**.

Las imágenes se comprimen solas. La dirección se crea con la fecha y el título, y no cambia aunque edites el título, para no romper enlaces compartidos.

## Corregir, despublicar o eliminar

Toca la entrada en la lista. **Actualizar** guarda los cambios, **Despublicar** la convierte en borrador y **Eliminar** la borra para siempre. Ante la duda, despublica.

## Páginas

Funcionan igual. Las de tipo interactivo (cuestionario, calendario de adviento) contienen código: edítalas solo si sabes HTML.

## Comentarios

Aparecen en la web en cuanto se envían. En **Comentarios** puedes:

- **Ocultar**: deja de verse y puedes volver a mostrarlo.
- **Eliminar**: no se puede deshacer.
- **Bloquear**: esa persona no podrá comentar desde ese navegador. Si borra sus datos podrá volver.

Nadie te avisa de comentarios nuevos: revisa el panel de vez en cuando. Hay uno antiguo oculto, publicidad de un falso remedio; decide si eliminarlo.

## Ajustes

Nombre, lema, descripción, correo público de contacto, redes, menú, imágenes destacadas de la portada, comentarios abiertos o cerrados, y renombrar o eliminar etiquetas. Cerrar los comentarios es la forma más rápida de frenar una oleada de spam.

## Buscadores y WhatsApp

En la web todo cambia al instante. La vista previa de un enlace recién publicado puede tardar hasta unas 6 horas en mostrar título e imagen, si está activada la actualización automática.

## Dar acceso a otra persona

No se hace desde el panel, por seguridad. En la consola de Firebase: **Authentication → Agregar usuario**, copia su UID y crea en **Firestore → admins** un documento cuyo ID sea ese UID, con un campo `email`. Para quitarle el acceso, borra ese documento.
