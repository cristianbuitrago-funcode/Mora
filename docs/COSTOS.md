# Costos y cuotas

Precios consultados en diciembre de 2026. Confírmalos en https://firebase.google.com/pricing y https://cloud.google.com/firestore/pricing.

**El sitio está hecho para el plan Spark: 0 USD y sin tarjeta. En Spark no puede haber cobros; al agotar una cuota, ese servicio se detiene hasta que se renueva.**

| Servicio | Gratis | Si se agota en Spark | Precio por encima (plan Blaze) |
|---|---|---|---|
| Hosting, transferencia | 360 MB al día | La web deja de servirse hasta que se renueva | 0,15 USD por GB |
| Hosting, espacio | 10 GB | No se puede desplegar | 0,026 USD por GB |
| Firestore, lecturas | 50.000 al día | La web usa la copia estática; sin comentarios ni panel | 0,03 USD por 100.000 * |
| Firestore, escrituras | 20.000 al día | No se puede comentar ni publicar | 0,09 USD por 100.000 * |
| Firestore, borrados | 20.000 al día | No se puede eliminar | 0,01 USD por 100.000 * |
| Firestore, espacio | 1 GiB | No se puede guardar | Según región |
| Authentication | 50.000 usuarios al mes | | |
| Storage | No se usa: exige Blaze | | |

\* Región us-central1, edición Standard. Otras regiones cambian.

## Cuántas visitas caben

El límite que se alcanzará primero es la transferencia de Hosting. Peso medido de una **primera** visita desde un celular:

| Página | Al abrir | Recorriéndola entera |
|---|---|---|
| Portada | 829 KB | 1.279 KB |
| Publicación | 583 KB | 836 KB |
| Publicaciones | 844 KB | 878 KB |

Son **aproximadamente entre 280 y 630 visitantes nuevos al día**. Quien vuelve gasta mucho menos, porque fuentes, código e imágenes quedan guardados. Una entrada con muchas imágenes grandes pesa más.

En Firestore, una visita normal gasta 1 lectura, y una publicación suma una por cada comentario mostrado. Un comentario son 2 escrituras.

## Si crece

Ejemplo con 1.000 visitantes nuevos al día a 1,3 MB: unos 1,3 GB diarios, unos 28 GB al mes por encima de lo gratuito, **alrededor de 4 USD al mes** en Blaze.

Opciones, de menor a mayor costo:

1. Seguir en Spark y aceptar cortes en días de mucho tráfico.
2. Servir los archivos (`dist/`) desde otro alojamiento gratuito con más transferencia y mantener Firebase para datos y panel. Hay que trasladar las redirecciones y cabeceras de `firebase.json`.
3. Pasar a Blaze. Conserva las cuotas gratuitas, pero **las alertas de presupuesto solo avisan: no detienen el cobro**.

No se ha activado ningún servicio de pago. Pasar a Blaze es decisión del dueño.
