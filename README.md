# GasTenerife

Observatorio de precios de carburante en Tenerife. Mapa, ranking, histórico, comparación entre estaciones y calculadora de ahorro.

Los precios salen del registro público del Ministerio para la Transición Ecológica y el Reto Demográfico. No hace falta una clave. La provincia de Santa Cruz de Tenerife incluye otras islas; la aplicación se queda solo con los municipios de Tenerife.

## Qué se puede enseñar

1. El mapa abre con las tres estaciones más baratas señaladas y el listado ordenado por precio.
2. En **Ubicación**, elige un ejemplo (Santa Cruz, La Laguna, Puerto de la Cruz, Los Cristianos o Costa Adeje) o el GPS. El orden pasa a cercanía y aparece un radio de 5 km.
3. Abre una estación: horario en hora canaria, todos los carburantes, evolución reciente y enlace para llegar.
4. **Ahorro** traduce la diferencia a un depósito, a un mes y a un año.
5. **Análisis** compara zonas, enseñas y municipios, y enseña cómo se ha movido el precio.
6. **Guardadas** anota el precio en el navegador para ver después si ha bajado.
7. **CSV** exporta la lista filtrada para abrirla en Excel.

## Publicar gratis en GitHub Pages

El repositorio tiene que ser público. En el plan gratuito, GitHub Pages no publica repositorios privados.

1. Crea un repositorio en GitHub y sube esta carpeta.
2. En el repositorio: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. El flujo `.github/workflows/pages.yml` se lanza al subir a `main` o `master`, cada mañana, o a mano desde la pestaña Actions.
4. Ese flujo vuelve a descargar los precios, reconstruye el histórico de 28 días y publica el sitio.

La dirección queda en la acción, con una forma parecida a `https://usuario.github.io/nombre-del-repo/`.

La aplicación también lee los precios en directo desde el navegador. Si el Ministerio no responde, usa la última copia guardada en el navegador y, si no hay, la copia incluida en `data/snapshot.json`.

## Abrirla en local

Hace falta servirla por HTTP. Si abres `index.html` con un doble clic, el navegador bloquea los datos.

```bash
npx serve .
```

Para refrescar la copia local y el histórico:

```bash
node scripts/build-data.mjs
```

Node 20 o superior.
