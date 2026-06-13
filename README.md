# WASTELAND

MMORPG-lite PvP de combate en tiempo real. Inspirado en Albion Online, AO (Ancient Origins) y la precisión de apuntado de CS2. El skill está en el aim, en inventariar bien y en usar las pociones en el momento justo — no en builds de personaje.

---

## Concepto central

- **PvP abierto**: todos los jugadores son hostiles entre sí, excepto los que estén en el mismo grupo (party). No hay zonas seguras permanentes.
- **Combate solo-mouse**: los hechizos se castean haciendo clic. El cursor importa — el aim es parte del skill.
- **Hitbox por tile de pies**: el targeting de cualquier entidad se calcula sobre su tile de los pies, nunca sobre el bounding box del sprite. Esto mantiene la consistencia independientemente del tamaño del arte.
- **Árbol de habilidades híbrido** *(diseño pendiente)*: todos los personajes tienen acceso a los mismos hechizos base. Specializar puntos es lo que te convierte en healer, CC, damage, o una clase y media si llegás al nivel máximo.

---

## Stack técnico

| Capa | Tecnología |
|---|---|
| **Servidor** | Node.js + TypeScript + socket.io (autoritativo) |
| **Cliente web** | React + PixiJS + CSS (en `web/`) |
| **Base de datos** | Supabase (auth, perfiles, amigos, personajes) |
| **Túnel** | cloudflared (trycloudflare.com — gratis, sin cuenta) |
| **Empaquetado cliente** | Tauri v2 (Rust + WebView) → `.exe` de ~58 MB |
| **Empaquetado servidor** | Tauri v2 → launcher `.exe` de ~2 MB |

El servidor es **autoritativo**: el cliente solo envía input y renderiza. Toda la lógica de combate, movimiento, cooldowns y colisiones vive en el servidor.

---

## Cómo funciona hoy

### Levantar el juego para testear

1. **Abrir Wasteland Server** (`wastelandprimeraversion/servidor/`):
   - Ingresar la ruta a la carpeta `server/` del proyecto
   - Presionar ▶ → el servidor arranca + cloudflared genera un túnel
   - Copiar la URL del túnel (ej: `https://xxxx.trycloudflare.com`)

2. **Abrir el cliente** (`wastelandprimeraversion/cliente/Wasteland_0.1.0_x64-setup.exe`):
   - En la pantalla de login, pegar la URL del túnel en el campo del servidor (botón 🖧)
   - Punto verde = conectado al servidor
   - Iniciar sesión con cuenta de Supabase

3. **En el menú principal**:
   - Seleccionar un personaje → `ENTRAR AL MUNDO`
   - Modo 1v1 activo → busca partida en el servidor
   - Modos 2v2/4v4 → PRÓXIMAMENTE

### Admin dashboard

El panel de administración está integrado en el launcher del servidor (tab JUGADORES, SALAS, INTERVALOS, HECHIZOS, CLASES). Permite:
- Ver jugadores online, HP, ping, zona
- Ver salas de duelo activas
- Modificar stats de hechizos **en vivo** (sin reiniciar)
- Modificar stats de clases en vivo
- Editar el cooldown cap global en vivo
- Guardar cambios a disco (persisten al reiniciar)

---

## Lo que está funcionando

- [x] Servidor autoritativo (tick rate configurable, snapshots a clientes)
- [x] Movimiento por tile con Y-sort visual
- [x] Combate PvP abierto — daña a cualquier jugador que no sea del grupo
- [x] Sistema de parties (invitar por clic, heals aliados, kick)
- [x] 6 hechizos base: daño, curación, inmovilizar, escudo, invisibilidad, proyección cuántica
- [x] Sistema de cooldowns con cap configurable desde el admin
- [x] Reconexión con grace period (el personaje aguanta X segundos antes de despawnear)
- [x] HUD: HP/energía, cooldowns visuales, banners de estado (CC, invisible, ghost)
- [x] Inventario + pociones (tecla U y clic derecho)
- [x] Pantalla de login con URL de servidor configurable (punto verde/rojo)
- [x] Menú principal completo: perfil, ELO, rangos, personajes, noticias, amigos
- [x] Sistema de amigos (solicitudes, aceptar, eliminar)
- [x] Múltiples personajes por cuenta (hasta 3 slots)
- [x] Tauri desktop client (instalador `.exe`)
- [x] Tauri server launcher con dashboard admin integrado
- [x] Túnel cloudflared automático — un solo URL para todo

---

## Lo que falta / hay que mejorar

### Gameplay
- [ ] **Árbol de habilidades** — el sistema de puntos y especialización
- [ ] **Progresión de niveles** — experiencia, subida de nivel, atributos
- [ ] **NPCs** — mobs con IA básica (aggro por tile, patrol areas, drop items)
- [ ] **Dungeons** — instancias con jefes, drops exclusivos, sistema de entrada
- [ ] **Minijuegos** — ideas pendientes de documentar
- [ ] **Fortalezas / control de zona** — PvP por objetivos
- [ ] **Inventario completo** — equipamiento, drops, economía

### Técnico
- [ ] **Mapas con Tiled** — los tiles son 32×32 px. Usar Tiled Map Editor (gratis, exporta JSON, compatible con Pixi). El sistema de zonas ya soporta múltiples mapas.
- [ ] **Pack de assets** — reemplazar sprites actuales por un pack completo con retoques propios
- [ ] **Online status amigos** — Supabase Realtime Presence está wired pero no funciona de forma confiable; simplificar o reemplazar con socket.io presence propio
- [ ] **2v2 / 4v4** — diseño y matchmaking del lado servidor
- [ ] **Auto-updater** — el parche vía URL ya existe en el servidor; falta wirear el mecanismo de update al cliente Tauri
- [ ] **Lore y modo offline** — documentación pendiente del usuario

### UX / UI
- [ ] Nuevo diseño de interfaz (mockups pendientes del usuario)
- [ ] Árbol de habilidades visual (mockup pendiente)
- [ ] Tienda, Noticias — actualmente estáticas/placeholder
- [ ] Sonido y música

---

## Notas de diseño (anotaciones propias)

- **Clases**: la idea no es que existan clases fijas, sino que la especialización de puntos en hechizos te *convierte* en esa clase. Un healer es alguien que maxeó Curación en Área. Un CC puro es alguien que tomó Inmovilizar hasta nivel 3 (que pasa a ser AoE). Se puede ser "clase y media" si se invirtió suficiente en dos ramas.
- **Hechizos por nivel**: nivel 1 inmoviliza 1 bicho 30s / nivel 2 lo inmoviliza 1 min / nivel 3 inmoviliza en área a múltiples. Igual para todos los hechizos.
- **Modo offline**: tiene una idea de lore propia. El modo online sería similar con diferencias mínimas.
- **Mapas**: necesitan un creador visual. Tiles de 32×32 px → usar **Tiled Map Editor**. Los mapas exportados en JSON ya pueden importarse directamente al sistema de zonas del servidor.
- **Assets**: buscar un pack de arte, retocarlo y actualizarlo como patch. El sistema de patches vía URL del servidor ya está listo.

---

## Problemas que surgieron y cómo se resolvieron

| Problema | Causa | Solución |
|---|---|---|
| Amigos no podían conectarse al servidor | El cliente siempre caía a `localhost` como fallback | Se eliminó el fallback; el servidor URL es obligatorio y configurable en runtime |
| Ping falso (siempre 0) | Se calculaba en el servidor sin medir RTT real | Se implementó ping/pong con timestamp del cliente |
| Tauri build fallaba (`devUrl` inválido) | `../frontend/index.html` no es un URI válido para Tauri | Se cambió a `http://localhost:1430` (no se usa en production build) |
| Error E0255 en Rust (macros duplicados) | Sección `[lib]` en `Cargo.toml` combinada con `generate_handler![]` en `lib.rs` | Se eliminó `[lib]` y se movió todo el código a `main.rs` |
| TypeScript errors en `adminNamespace.ts` | Casts de tipo incorrectos en objetos mutados | Se usó el patrón `(obj as unknown as Record<string, unknown>)[field]` |
| Ícono de Tauri no cuadrado | Se usó un sprite sheet rectangular como fuente | Se usó `tiles/wall.png` (tile cuadrado) como ícono |
| Cooldown cap era constante en código | `const SPELL_CD_CAP = 1` no se podía cambiar en runtime | Se movió a `CONFIG.spellCdCap`, expuesto vía admin socket `set_config` |
| Botón "Buscar Duelo 1v1" en HUD del mundo | Quedó de una versión anterior con matchmaking por botón | Se eliminó; el PvP ahora es abierto (hostil salvo party) |
| Cola Supabase 2v2/4v4 rota | El sistema de matchmaking pasó al servidor autoritativo | Se eliminó todo el código de `matchmaking_queue` de Supabase |

---

## Estructura del proyecto

```
Gameproyecto/
├── server/          # Servidor autoritativo Node+TS+socket.io
│   └── src/
│       ├── config.ts          # CONFIG global (tickRate, cdCap, adminToken…)
│       ├── world/World.ts     # Simulación: movimiento, combate, parties
│       ├── net/               # Namespaces socket.io (/game, /admin)
│       └── shared/gameData.ts # Hechizos y clases (cargados de JSON)
├── web/             # Cliente React+PixiJS
│   ├── src/
│   │   ├── engine/GameEngine.ts   # Loop de render, input, netcode cliente
│   │   ├── screens/               # Login, Menu, Game, CharSelect
│   │   ├── lib/                   # Supabase, socket.io client, netClient
│   │   └── store.ts               # Estado global (Zustand)
│   └── public/data/   # spells.json, classes.json, mapas
├── desktop/         # Tauri v2 — empaqueta web/dist → .exe cliente (~58MB)
├── server-desktop/  # Tauri v2 — launcher del servidor con admin dashboard (~2MB)
│   └── frontend/    # HTML/CSS/JS del panel de administración
└── wastelandprimeraversion/  # (en Desktop) — instaladores listos para distribuir
    ├── cliente/     # Wasteland_0.1.0_x64-setup.exe
    └── servidor/    # Wasteland Server_0.1.0_x64-setup.exe
```

---

## Comandos útiles (desarrollo)

```bash
# Servidor (modo dev con hot-reload)
cd server && npm run dev

# Cliente web (dev server en localhost:5173)
cd web && npm run dev

# Build cliente web (genera web/dist)
cd web && npm run build

# Build instalador cliente (requiere Rust instalado)
cd desktop && npm run tauri build

# Build instalador servidor
cd server-desktop && npm run tauri build
```

---

*v0.1.0 — Primera versión empaquetada y testeable*
