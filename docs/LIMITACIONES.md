# Limitaciones y pendientes

## Pendiente del dueño

- Crear el proyecto de Firebase y desplegar ([pasos](DESPLIEGUE.md)). Sin esto no hay panel ni comentarios nuevos en internet.
- Revisar las categorías asignadas, el texto de «Acerca de nosotros» (formado con la página original «¿Quiénes somos?») y si el aviso navideño debe seguir.
- Indicar un correo público de contacto: el blog no tenía ninguno.

## Contenido

- **El archivo XML recibido era la plantilla del blog, no una copia del contenido.** Todo se tomó de los datos públicos de Blogger. Los borradores y las entradas privadas no aparecen ahí; si existen, hay que exportarlos desde Blogger → Configuración → Crear copia de seguridad e importarlos con `npm run import -- --file archivo`.
- **El blog no usaba etiquetas.** Las 7 categorías se asignaron por tema durante la migración; se cambian en el panel.
- **4 videos alojados en Blogger** (en 3 publicaciones) siguen reproduciéndose desde Blogger. Si se borra el blog se pierden: conviene subirlos a YouTube. Los de YouTube siguen incrustados.
- **Algunas imágenes están enlazadas a otras webs** (images.openai.com, i.redd.it, static.dw.com) y pueden desaparecer o haber desaparecido. Las 399 alojadas en Blogger sí se copiaron.
- La tabla periódica original se sustituyó por la nueva; su dirección antigua redirige.
- Un comentario antiguo con publicidad de un falso remedio se migró oculto, no borrado.
- La clave personal de la NASA que estaba en el blog no se copió. Es visible en el código del blog: conviene reemplazarla.
- El sitio se llama «Astroquímica Web», como se pidió; el blog se titulaba «Astro - Química».

## Funciones

- No hay botón para que los visitantes reporten comentarios, ni avisos de comentarios nuevos, ni filtro de palabras. La estructura permite añadirlos.
- El límite de frecuencia y el bloqueo van ligados al navegador. Alguien insistente puede borrar sus datos y volver; App Check lo dificulta, pero no está activado ni probado.
- Las noticias dependen de rss2json y de la NASA: si fallan, se muestra un aviso.
- Las imágenes subidas ocupan espacio de Firestore (1 GiB gratis).
- Buscadores y redes ven lo nuevo tras la siguiente compilación automática.
- La redirección desde Blogger usa JavaScript, no 301.

## Sin probar

Lista completa en [PRUEBAS.md](PRUEBAS.md#sin-probar).
