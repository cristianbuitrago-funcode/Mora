# Astroquímica Web

Reconstrucción independiente de https://astroquimicaweb.blogspot.com: 150 publicaciones, sus páginas, imágenes y comentarios, con panel de administración y comentarios en tiempo real.

![Portada](docs/capturas/inicio.jpg)

## Documentación

| Documento | Para quién |
|---|---|
| [Guía de administración](docs/GUIA-ADMINISTRADOR.md) | Dueño del sitio: publicar desde el celular |
| [Despliegue](docs/DESPLIEGUE.md) | Quien conecte Firebase y publique |
| [Costos y cuotas](docs/COSTOS.md) | Quien decida sobre gastos |
| [Limitaciones y pendientes](docs/LIMITACIONES.md) | Todos |
| [Pruebas](docs/PRUEBAS.md) | Desarrollo |
| [Inventario migrado](docs/INVENTARIO.md) | Verificar contenido y URL |
| [Redirección de Blogger](docs/redireccion-blogger.html) | Último paso del despliegue |

## Instalar y ejecutar

Requiere Node.js 22. Los emuladores necesitan además Java 21 o posterior.

```bash
npm ci
npm run dev                 # sin Firebase: muestra la copia estática de content/, sin comentarios nuevos ni panel
```

Con panel y comentarios, sin tocar un proyecto real:

```bash
cp .env.test .env.local     # apunta a los emuladores; bórralo antes de compilar para producción
npm run emulators           # terminal 1
npm run seed:emulator       # terminal 2
npm run dev                 # terminal 3
```

El emulador empieza sin cuentas. Para crear una de prueba y hacerla administradora:

```bash
curl "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x" \
  -H 'content-type: application/json' -d '{"email":"admin@prueba.test","password":"clave-de-prueba"}'
npm run seed:emulator -- --admin admin@prueba.test
```

## Estructura

```
content/            Contenido migrado (origen del primer sembrado y copia de respaldo)
public/media/       Imágenes migradas en WebP
src/cosmos/         Fondo espacial: motor, escenas y modos completo, ligero y fijo
src/pages/          Páginas públicas
src/admin/          Panel (/admin)
src/data/           Acceso a Firebase, saneado de HTML y elementos químicos
scripts/            Importar, sembrar, copia estática y HTML para buscadores
tests/              Unitarias, reglas de seguridad y extremo a extremo
firestore.rules     Seguridad: todo permiso se decide aquí, no en la interfaz
```

## Cómo funciona

- **Lectura.** Cada compilación guarda una copia estática del contenido. Al entrar, la web lee un solo documento (`settings/site`) y compara su versión: si no hay cambios usa la copia; si los hay, lee Firestore. Si Firestore no responde, sigue funcionando con la copia.
- **Publicación.** Lo que se publica en el panel se ve al instante. `.github/workflows/publicar.yml` regenera cada 6 horas el HTML que leen buscadores y redes.
- **Imágenes.** Firebase Storage exige un plan con facturación, así que el navegador las comprime y se guardan en Firestore (`media`); al compilar pasan a ser archivos estáticos.
- **Comentarios.** El visitante solo escribe nombre y texto. Al enviar se crea una sesión anónima invisible, que sirve para limitar la frecuencia.

## Datos en Firestore

| Colección | Contenido | Lectura | Escritura |
|---|---|---|---|
| `posts`, `pages` | Contenido y estado | Pública si está publicado | Administradores |
| `media` | Imágenes subidas | Pública | Administradores |
| `settings` | Ajustes y versión | Pública | Administradores |
| `comments` | Comentarios | Pública si son visibles | Crear: visitantes validados. Ocultar o eliminar: administradores |
| `rateLimits` | Límite por visitante | No pública | Solo junto con un comentario |
| `bans` | Visitantes bloqueados | No pública | Administradores |
| `admins` | Quién administra | No pública | Solo consola de Firebase o script |

## Comandos

| Comando | Acción |
|---|---|
| `npm run build` | Copia de contenido, tipos, compilación y HTML por ruta en `dist/` |
| `npm run import -- --blog URL` | Vuelve a leer el blog original |
| `npm run seed -- --project ID --key archivo.json` | Sube `content/` a Firestore sin pisar lo existente |
| `npm run deploy` | Compila y despliega |
