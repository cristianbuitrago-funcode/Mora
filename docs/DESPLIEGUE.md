# Despliegue

Nada de esto se ha ejecutado aún contra un proyecto real: se probó con los emuladores oficiales. Hace falta un computador una sola vez; después todo se administra desde el celular.

## Solo con celular (proyecto `astro-2c9bf`, ya configurado)

1. Firebase → Configuración → **Cuentas de servicio** → generar clave privada. Es secreta: no la compartas ni la subas al repositorio.
2. GitHub → repositorio → **Settings → Secrets and variables → Actions → New repository secret**: nombre `FIREBASE_SERVICE_ACCOUNT` y, como valor, todo el contenido del archivo.
3. Google Cloud → IAM: añade a la cuenta `firebase-adminsdk-…` el rol **Administrador de índices de Cloud Datastore**. El que trae no basta para los índices.
4. **Actions → Instalación inicial → Run workflow**.
5. Borra el archivo del celular. La tarea «Publicar sitio» sigue usando el secreto cada 6 horas.

Las secciones siguientes son la alternativa con computador o para otro proyecto. La configuración pública está en `.env.production`, que tiene prioridad sobre `.env`.

## 1. Crear el proyecto

1. En https://console.firebase.google.com crea un proyecto con la cuenta de Google del dueño. Deja el plan **Spark** (gratis, sin tarjeta). No hace falta Analytics.
2. **Firestore Database → Crear base de datos**, edición **Standard**, modo de producción. La ubicación no se puede cambiar después.
3. **Authentication → Método de acceso**: activa **Correo electrónico/contraseña** y **Anónimo**.
4. **Authentication → Usuarios → Agregar usuario**: crea la cuenta del dueño con una contraseña larga y única.
5. **Configuración del proyecto → Tus apps → Web**: registra la app y copia los valores.

> No desactives en Authentication la creación de cuentas por usuarios: también bloquearía las sesiones anónimas y, con ellas, los comentarios. Que alguien cree una cuenta no le da ningún permiso: solo administra quien figure en `admins`.

## 2. Configurar

```bash
npm ci
```

Edita `.env.production` y `.firebaserc` con los valores del paso anterior y con `VITE_SITE_URL` (por ejemplo `https://ID.web.app`, sin barra final). Si creaste `.env.local` para desarrollo, bórralo.

## 3. Reglas, contenido y primer administrador

```bash
npx firebase login
npx firebase deploy --only firestore --project ID
```

En **Configuración del proyecto → Cuentas de servicio** genera una clave privada y guárdala **fuera del repositorio**. Da acceso total al proyecto.

```bash
npm run seed -- --project ID --key /ruta/clave.json --admin correo-del-dueño
```

Son unas 170 escrituras (el límite gratuito es de 20.000 al día). Repetirlo es seguro: si el sitio ya tiene contenido no carga nada. Al terminar, **borra la clave** y revócala en Google Cloud → Cuentas de servicio.

## 4. Publicar

```bash
npm run deploy -- --project ID
```

Comprueba portada, una publicación, `/tabla-periodica`, `/admin`, un comentario desde otro dispositivo y ocultarlo desde el panel. Comprueba también las noticias y la imagen del día, que no se pudieron probar contra sus servicios reales.

## 5. Actualización automática (recomendado)

Los cambios del panel se ven sin esto, pero buscadores y vistas previas en redes usan el HTML de la última compilación. En GitHub → **Settings → Secrets and variables → Actions**:

- **Secreto** `FIREBASE_SERVICE_ACCOUNT`: JSON de una cuenta de servicio creada solo para esto, con el rol **Administrador de Firebase Hosting**. Si el despliegue indica que falta un permiso, añade solo ese.

GitHub ejecuta la programación únicamente desde la rama predeterminada, así que el código debe estar allí. Además se ejecuta con cada cambio en `main`; si tu rama tiene otro nombre, ajústalo en `publicar.yml`. Pruébalo a mano en **Actions → Publicar sitio → Run workflow**. GitHub puede pausar las tareas programadas de repositorios públicos sin actividad.

## 6. Redirigir el blog antiguo

Solo cuando el sitio nuevo esté revisado:

1. Si se publicó algo en Blogger desde la migración, ejecuta `npm run import -- --blog https://astroquimicaweb.blogspot.com`, revisa los cambios, y repite el sembrado con `--faltantes` y el despliegue. Ojo: también vuelve a crear lo que se haya eliminado en el panel.
2. En Blogger → **Tema**, descarga una copia de seguridad.
3. Pega [redireccion-blogger.html](redireccion-blogger.html) con tu dirección. Las rutas son idénticas.

Blogger no permite redirecciones 301 hacia otro dominio; esta usa JavaScript, y los buscadores pueden tardar más en trasladar la posición. No borres el blog.

## 7. Opcional

- **Dominio propio**: Hosting → Agregar dominio. Después cambia `VITE_SITE_URL` y vuelve a publicar.
- **App Check** contra bots: crea una clave reCAPTCHA v3, ponla en `VITE_RECAPTCHA_SITE_KEY`, publica, observa las métricas y solo entonces activa la exigencia en Firestore. No está probado: exigirlo sin verificar dejaría la web sin comentarios ni panel.
- **Clave de la NASA**: gratuita en https://api.nasa.gov, en `VITE_NASA_API_KEY`. Sin ella se usa `DEMO_KEY`, con un límite muy bajo.

## Volver atrás

Hosting → Historial de versiones → Revertir. Para el blog, restaura la copia del tema.
