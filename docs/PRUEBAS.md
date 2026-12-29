# Pruebas

Diciembre de 2026, con los emuladores oficiales de Firebase y Chromium.

| Conjunto | Resultado | Comando |
|---|---|---|
| Unitarias y reglas de seguridad | 19 de 19 | `npm run test:unit` y `npm run test:rules` |
| Extremo a extremo | 18 de 18 | ver abajo |
| Tipos y compilación | Sin errores | `npm run build` |

```bash
MODE=test npm run content && npx vite build --mode test && MODE=test node scripts/prerender.mjs && npm run test:e2e
```

Después, vuelve a ejecutar `npm run build` antes de desplegar.

## Comprobado

- **Seguridad**: un visitante no puede publicar, editar ni borrar contenido, modificar comentarios ajenos, saltarse la espera de 15 s o el máximo de 40 al día, comentar bloqueado, ni hacerse administrador. Una cuenta con contraseña que no figure en `admins` tampoco entra al panel.
- **Comentarios**: llegan a otro visitante en torno a 1 segundo; el HTML escrito se muestra como texto.
- **Panel en pantalla de celular**: crear, guardar borrador, publicar, editar, despublicar y eliminar, con imagen; páginas, moderación y bloqueo.
- **Sitio**: navegación, búsqueda, paginación, tabla de 118 elementos, reloj, cuestionario, movimiento reducido, error 404, redirecciones, cabeceras, datos para buscadores y ausencia de desbordamiento entre 320 y 1440 px.
- **Consumo**: 1 lectura por visita cuando no hay cambios, y funcionamiento sin Firestore.
- **Migración**: 150 publicaciones, 7 páginas y 14 comentarios, iguales a los totales del blog; las 150 URL coinciden con su sitemap.

## Sin probar

- Un proyecto real de Firebase, el despliegue, la tarea automática de GitHub y App Check.
- Noticias e imagen del día contra sus servicios reales: se probaron con respuestas simuladas.
- La redirección en Blogger.
- Celulares físicos, iPhone, Safari y Firefox: solo se emuló un Android en Chromium.
- El correo de recuperación de contraseña.
- Lectores de pantalla y Lighthouse.

`npm audit` señala 14 avisos (13 moderados y 1 alto) en las herramientas de desarrollo; las dependencias que llegan al navegador dan 0.
