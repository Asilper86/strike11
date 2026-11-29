# Penalty Fever Pro — 1ª & 2ª División (5 Países) + Europa 2026/27

Versión profesional y modular de **Penalty Fever**, con las **5 Grandes Ligas Europeas y sus 5 Segundas Divisiones (Temporada 2026/27 — 214 clubes)**, ascensos con Playoff a muerte súbita, clasificación progresiva a **UEFA Champions League, Europa League y Conference League** integrada en el Modo Carrera, **escudos oficiales reales vía API**, motor gráfico 2.5D/3D mejorado y diseño *mobile-first* totalmente responsive.

## Estructura del Proyecto

```text
penaltyFever202627/
├── index.html                  # Entrada principal (GitHub Pages root)
├── .nojekyll                   # Publicación directa sin Jekyll en GitHub Pages
├── manifest.json               # Manifiesto PWA para móvil
├── package.json                # Scripts de arranque local
├── server.mjs                  # Servidor HTTP estático (Node nativo)
├── assets/
│   └── favicon.svg
├── styles/
│   ├── tokens.css              # Paleta broadcast, tipografía y safe-area móvil
│   ├── base.css                # Base tipográfica, botones, badges API y glassmorphism
│   ├── views.css               # Inicio, Configuración 1ª/2ª, Hub de Carrera y Cuadros UEFA
│   └── match.css               # HUD de retransmisión, canvas full-viewport y modales
└── src/
    ├── main.js
    ├── data/                   # 214 clubes actuales 2026/27 (10 ligas + Resto de Europa)
    │   ├── leagues.js
    │   ├── clubs-laliga.js     # 🇪🇸 LaLiga EA Sports (20)
    │   ├── clubs-laliga2.js    # 🇪🇸 LaLiga Hypermotion (22)
    │   ├── clubs-premier.js    # 🏴󠁧󠁢󠁥󠁮󠁧󠁿 Premier League (20)
    │   ├── clubs-championship.js # 🏴󠁧󠁢󠁥󠁮󠁧󠁿 EFL Championship (24)
    │   ├── clubs-seriea.js     # 🇮🇹 Serie A Enilive (20)
    │   ├── clubs-serieb.js     # 🇮🇹 Serie BKT (20)
    │   ├── clubs-bundesliga.js # 🇩🇪 Bundesliga (18)
    │   ├── clubs-bundesliga2.js# 🇩🇪 2. Bundesliga (18)
    │   ├── clubs-ligue1.js     # 🇫🇷 Ligue 1 McDonald's (18)
    │   ├── clubs-ligue2.js     # 🇫🇷 Ligue 2 BKT (18)
    │   ├── clubs-europe.js     # 🌍 Resto de Europa UEFA (16)
    │   └── index.js
    ├── engine/                 # Motor gráfico 2.5D/3D, física y audio
    │   ├── AudioEngine.js
    │   ├── DeformableNet.js
    │   ├── Renderer.js         # Videomarcador en grada, haces de luz, banderas, km/h
    │   └── PenaltyEngine.js
    ├── career/                 # 10 ligas + Playoffs + Europa integrada en Carrera
    │   ├── Simulation.js
    │   ├── EuropeanEngine.js
    │   └── CareerManager.js
    └── ui/
        ├── BadgeService.js     # API de escudos oficiales reales (ESPN + caché local)
        ├── Shields.js          # Renderizador híbrido API PNG + fallback SVG
        ├── Storage.js          # Autoguardado, 3 ranuras manuales y Export/Import JSON
        └── UIController.js
```

## Cómo ejecutarlo en local

```bash
npm start
```

Abre `http://127.0.0.1:3000` en tu navegador (PC o móvil).
