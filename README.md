# Penalty Fever Pro — 5 Grandes Ligas & Europa 2026/27

Versión profesional y modular del juego de penaltis **Penalty Fever**, con las **5 Grandes Ligas Europeas (Temporada 2026/27)** y las **3 Competiciones UEFA** (Champions League, Europa League y Conference League), motor físico 2.5D/3D mejorado y diseño *mobile-first* totalmente responsive.

## Estructura del Proyecto

```text
penaltyFever202627/
├── index.html                  # Entrada principal de la aplicación
├── manifest.json               # Manifiesto PWA para móvil
├── package.json                # Scripts de arranque local
├── server.mjs                  # Servidor HTTP estático (Node nativo, sin dependencias)
├── assets/
│   └── favicon.svg             # Icono vectorial
├── styles/
│   ├── tokens.css              # Paleta, temas de competición y safe-area móvil
│   ├── base.css                # Base tipográfica, botones y glassmorphism
│   ├── views.css               # Pantallas de Inicio, Carrera, Ligas y Cuadros UEFA
│   └── match.css               # HUD de retransmisión, canvas full-viewport y modales
└── src/
    ├── main.js                 # Punto de entrada ES Modules
    ├── data/                   # 112 clubes actuales 2026/27 y configuración de ligas
    │   ├── leagues.js
    │   ├── clubs-laliga.js     # 20 clubes LaLiga EA Sports
    │   ├── clubs-premier.js    # 20 clubes Premier League
    │   ├── clubs-seriea.js     # 20 clubes Serie A Enilive
    │   ├── clubs-bundesliga.js # 18 clubes Bundesliga
    │   ├── clubs-ligue1.js     # 18 clubes Ligue 1 McDonald's
    │   ├── clubs-europe.js     # 16 clubes del Resto de Europa (UEFA)
    │   └── index.js
    ├── engine/                 # Motor gráfico, física y audio
    │   ├── AudioEngine.js      # Audio sintetizado Web Audio API (móvil y PC)
    │   ├── DeformableNet.js    # Red 3D masa-muelle deformable
    │   ├── Renderer.js         # Estadios temáticos (UCL/UEL/UECL/Ligas), jugadores y balón
    │   └── PenaltyEngine.js    # Física con efecto Magnus, colisiones 3D y cámara lenta
    ├── career/                 # Motor de ligas y competiciones europeas
    │   ├── Simulation.js       # Calendarios Berger, simulador y clasificaciones
    │   ├── EuropeanEngine.js   # Fase de Grupos + Cuartos, Semis y Final (UCL/UEL/UECL)
    │   └── CareerManager.js    # Modo Carrera multitemporada (5 ligas + Europa en paralelo)
    └── ui/
        ├── Shields.js          # Generador procedural de escudos SVG
        ├── Storage.js          # Autoguardado, 3 ranuras manuales y Export/Import JSON
        └── UIController.js     # Controlador de vistas, controles táctiles y HUD
```

## Cómo ejecutarlo en local

```bash
npm start
```

Luego abre `http://127.0.0.1:3000` en tu navegador (PC o móvil).
