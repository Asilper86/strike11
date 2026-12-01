# Once Metros 26/27 — 1ª & 2ª División (5 Países) + Europa UEFA

Simulador profesional de tandas de penaltis **100% original**, con las **5 Grandes Ligas Europeas y sus 5 Segundas Divisiones (Temporada 2026/27 — 214 clubes)**, ascensos con Playoff a muerte súbita, clasificación progresiva a **UEFA Champions League, Europa League y Conference League** integrada en el Modo Carrera, **dificultad adaptativa real según el nivel de cada equipo**, motor gráfico 2.5D/3D mejorado y **3 estilos de diseño para los menús** totalmente responsive a móvil.

## Novedades Principales

- **Marca original: Once Metros 26/27** (identidad propia, escudo `11M`, manifiesto PWA y vallas LED personalizadas).
- **Dificultad Adaptativa por Equipo (`DifficultyProfile.js`)**: la IA de cada partido se calibra según el nivel (★70 a ★91) de tu club y del rival — velocidad de medidores, anchura de la zona verde, reflejos y alcance del portero, precisión hacia las escuadras, curva Magnus, tiros Panenka y tiempo de lectura.
- **Gráficos y Partidos Mejorados**: atmósferas dinámicas (noche, atardecer, lluvia fina, estrellas UCL), videomarcador HD con escudos oficiales y tanda en directo, vallas LED reactivas al gol, red 3D densa, cámara con seguimiento lateral, detección de tiros decisivos/muerte súbita y telemetría de velocidad en km/h.
- **3 Estilos de Menú Intercambiables y Responsive**:
  1. **📺 Broadcast Nocturno**: estadio nocturno, glassmorphism y acento eléctrico.
  2. **☀️ Estadio Día (Editorial)**: diseño claro de alto contraste ideal para móvil a plena luz.
  3. **👑 Noche Dorada (Gala)**: carbono mate y oro Champions con geometría de gala.

## Estructura del Proyecto

```text
penaltyFever202627/
├── index.html                  # Entrada principal (GitHub Pages root)
├── .nojekyll                   # Publicación directa sin Jekyll en GitHub Pages
├── manifest.json               # Manifiesto PWA para móvil
├── package.json                # Scripts de arranque local
├── server.mjs                  # Servidor HTTP estático (Node nativo)
├── assets/
│   └── favicon.svg             # Emblema 11M Once Metros
├── styles/
│   ├── tokens.css              # Paleta base, tipografía y safe-area móvil
│   ├── base.css                # Base tipográfica, botones y componentes comunes
│   ├── views.css               # Inicio, Configuración 1ª/2ª, Hub de Carrera y Cuadros UEFA
│   ├── match.css               # HUD de retransmisión, canvas full-viewport y modales
│   └── themes.css              # Los 3 estilos de diseño de menús + componentes adaptativos
└── src/
    ├── main.js
    ├── data/                   # 214 clubes actuales 2026/27 (10 ligas + Resto de Europa)
    ├── engine/                 # Motor gráfico 2.5D/3D, IA adaptativa, física y audio
    │   ├── AudioEngine.js
    │   ├── DeformableNet.js
    │   ├── DifficultyProfile.js
    │   ├── Renderer.js
    │   └── PenaltyEngine.js
    ├── career/                 # 10 ligas + Playoffs + Europa integrada en Carrera
    └── ui/                     # Controlador UI, 3 estilos, escudos y persistencia
```

## Cómo ejecutarlo en local

```bash
npm start
```

Abre `http://127.0.0.1:3000` en tu navegador (PC o móvil).
