# OLD DOCs - WILL BE REWRITTEN - CATN – Computer-Assisted Train Notification

A real-time web application for modular model railroad dispatch operations, based on the German **Rechnergestützte Zugmeldung (RgZm)** protocol.

## Quick Start

```bash
# 1. Install all dependencies
npm run install:all

# 2. Configure admin password (optional)
cp src/backend/.env.example src/backend/.env
# Edit .env: set ADMIN_PASSWORD=your_password

# 3. Build the frontend
npm run build:frontend

# 4. Start the server
npm start
# → Open http://localhost:4000
```

For development with hot-reload:
```bash
npm run dev:backend   # Terminal 1
npm run dev:frontend  # Terminal 2 → http://localhost:3000
```

## Architecture

| Layer | Stack |
|---|---|
| Backend | Node.js + Express + Socket.io |
| Frontend | React + Tailwind CSS + Lucide Icons |
| Persistence | JSON file (`layout_state.json`) |

## Login

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | Set via `ADMIN_PASSWORD` env var (default: `admin123`) |
| Dispatcher | Station name from dropdown | Lowercase station name without diacritics (e.g. `munchen`) |

- Admin session: 15 minute inactivity timeout  
- Dispatcher session: 24 hour timeout  
- Sessions persist across page refresh via localStorage token

## Admin Workflow

1. **Import ZIP** – Upload a `.zip` file containing tab-delimited `.txt` files named after each station (e.g. `rosenheim.txt`). This immediately logs out all dispatchers.
2. **Configure Stations** – Set left/right neighbor names, phone number, and phone font size per station.
3. **Info Boxes** – Map Freight IDs to human-readable messages shown in the dispatcher's Info modal.
4. **Save State** – Persists current train positions to disk; survives server restarts.
5. **Reset Layout** – Resets to the originally imported timetables, clears all train states and logs.
6. **Delete Layout** – Wipes everything.

## Timetable File Format

Each station file is tab-delimited (`\t`), one train per line:

```
col 0: Arrival time      (e.g. 0.30)
col 1: Departure time    (e.g. 1.30)
col 2: Train ID          (e.g. Mn 84200)
col 3: [blank]
col 4: [blank]
col 5: Platform/Track    (e.g. 4)
col 6: Previous station  (e.g. Hod)
col 7: Next station      (e.g. Kob)
col 8: Freight IDs       (e.g. -MN1_Daak-  or  ->FT_1  or  FT_1->)
col 9: Locomotive ID     (e.g. -HV_MN1-)
```

Freight prefix `->FT_1` = unload/disconnect. Suffix `FT_1->` = load/connect.

## Train Workflow (Dispatcher)

```
[+] Add train → offered? → [✓] Accept / [−] Reject
     ↓ (at station, arrived)
[Arrival time] Click to confirm arrival
     ↓
[Departure time] Click to confirm departure  
     ↓
[→] Offer to next station → neighbor accepts/rejects
     ↓
[↺] Retract (only before neighbor confirms arrival)
[✗] Remove train (ends service system-wide)
```

## Real-Time Events (Socket.io)

| Event | Direction | Purpose |
|---|---|---|
| `client:join` | C→S | Authenticate & join station room |
| `layout:full` | S→C | Full state sync on connect |
| `train:add` | C→S | Activate a train at this station |
| `train:offer` | C→S | Offer train to next station |
| `train:accept` | C→S | Accept incoming offer |
| `train:reject` | C→S | Reject incoming offer with reason |
| `train:arrivalConfirmed` | C→S | Train physically arrived |
| `train:departureConfirmed` | C→S | Train physically departed |
| `train:retract` | C→S | Pull train back |
| `train:remove` | C→S | End train service |
| `train:incomingOffer` | S→C | Alert: neighbor is offering a train |
| `session:invalidated` | S→C | Force logout (import/delete) |
