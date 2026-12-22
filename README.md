# Portfolio de Estíbaliz Cortés

Mi habitación convertida en currículum: una escena 3D que flota sobre el río en Sevilla y pasa de amanecer a noche según bajas por la página. Cada objeto es una sección.

- **Acuario:** sobre mí. La cámara entra en el agua y los guppies siguen al ratón.
- **Escritorio:** tecnologías. El portátil ejecuta la primera versión de la web, en pixel art, y se puede jugar.
- **Jaula de agapornis:** experiencia.
- **Fiona, mi *Pionus senilis*:** FITona, mi proyecto personal.
- **Estantería, caballete y puerta:** formación, aficiones y contacto.

El botón «CV en texto» muestra el currículum en una página lista para imprimir. También se abre si el navegador no tiene WebGL.

## Tecnología

Three.js, shaders GLSL propios y JavaScript sin framework. Los modelos se generan por código. La calidad se ajusta sola a la potencia del equipo y se respeta la preferencia de movimiento reducido.

## Uso

```
npm install
npm start
```

Abre http://localhost:4173. Para generar la versión publicable: `npm run build`.

## Archivos

| Archivo | Contenido |
| --- | --- |
| `index.html`, `style.css` | Textos y diseño |
| `src/main.js` | Cámara, luz, interacción |
| `src/room.js` | Habitación y muebles |
| `src/creatures.js` | Fiona, agapornis y guppies |
| `src/world.js` | Cielo, Sevilla, río y agua del acuario |
| `src/fx.js` | Efectos de imagen |
| `src/painting.js` | Cuadro que se pinta solo |
| `src/pixelroom.js` | Habitación original en pixel art |
