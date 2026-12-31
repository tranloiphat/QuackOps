# 🦆 Quack Ops — Real-time 3D Social Deduction Multiplayer Game

![Quack Ops Mockup](./docs/mockup.jpg)

**Quack Ops** is a 3D low-poly social deduction & third-person shooter inspired by *Pigeon Agents*, set in a natural swamp/pond habitat. Players disguise themselves as ordinary yellow ducks among a flock of AI ducks—swimming, waddling, quacking, pecking, and diving—while observing suspicious ducks through binoculars and eliminating rival Duck Agents before getting caught.

---

## Architecture & Tech Stack

- **Frontend (3D Web Client):** `TypeScript`, `Three.js`, `Vite`, `HTML5/CSS3`
- **Backend (Planned Phase 2–3):** `Java 21`, `Spring Boot 3`, `Spring WebSocket`, `Spring Security (JWT)`, `Spring Data JPA`
- **Database & State:** `PostgreSQL` (persistent users, stats, match history, leaderboards — see [`docs/schema.sql`](./docs/schema.sql)) + In-Memory / `Redis` for 20Hz live room state.
- **Desktop Packaging (Planned Phase 5):** `Electron` / `Tauri`

---

## Project Structure

```text
Game ShootingDuck/
├── docs/
│   ├── mockup.jpg             # 3D Low-Poly UI concept mockup
│   └── schema.sql             # PostgreSQL DDL & composite indexes
├── duck-agents-client/        # Phase 1: TypeScript + Three.js 3D Web Client
└── duck-agents-server/        # Phase 2-3: Java 21 + Spring Boot 3 Backend
```

---

## Controls (Phase 1 Prototype)

| Key | Action |
|---|---|
| `W A S D` | Waddle (on land/dock) / Swim (in pond) |
| `Mouse Move` | Rotate camera & aim (click canvas to lock pointer) |
| `Space` | Hop |
| `Q` | Quack (disguise action) |
| `E` | Dive underwater (in pond, uses stamina) |
| `F` | Peck (eat floating bread crumbs / disguise) |
| `1` | Equip **Revolver** (6 rounds — puts on sunglasses & triggers `REVEALED!`) |
| `2` | Equip **Binoculars** (Right-click or Left-click to zoom `4.0x`) |
| `3` | Equip **Bread Grenade** (attracts nearby NPC ducks & explodes) |
| `4` | **Disguise Mode** (holster weapon & blend in) |
| `Left Click` | Shoot / Throw / Toggle Zoom |
| `R` | Reload Revolver |

---

## Quick Start (Phase 1 — Solo vs AI Agents)

```bash
cd duck-agents-client
npm install
npm run dev
```

Open the URL printed by Vite (default `http://localhost:5173`).

---

## Roadmap

- [x] **Phase 0:** Technical Design Document, ERD, PostgreSQL Schema, Visual Mockup
- [x] **Phase 1:** 3D Low-Poly Web Prototype (`duck-agents-client`) — Swamp pond map, NPC duck flock, rival AI Duck Agents, disguise actions, Revolver, Binoculars 4x, Bread Grenade, `REVEALED!` state, HUD & Web Audio sound effects
- [ ] **Phase 2:** Java 21 + Spring Boot 3 REST Backend (JWT Auth, Match History, Global Leaderboard, Swagger UI)
- [ ] **Phase 3:** Real-time Multiplayer via Spring WebSocket (20Hz Server-Authoritative Game Loop & Anti-Cheat)
- [ ] **Phase 4:** Cosmetics Shop, Destructible Dock Props, Custom Maps
- [ ] **Phase 5:** Docker Compose, Live Deployment & PC Packaging (Tauri / Electron)
