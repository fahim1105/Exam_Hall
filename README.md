# ExamHall — Online Proctored Examination Platform

ExamHall is a full-stack MERN (MongoDB native driver, Express 5, React 19, Node.js) online MCQ examination platform with real-time WebRTC video/audio proctoring, server-enforced timing, and anti-cheating event logging.

## Honest Proctoring Note
Browser-based proctoring cannot detect a second physical device (such as a phone) outside the camera's field of view. Live webcam + microphone streaming paired with active instructor supervision is the strongest deterrent.

---

## 1. Prerequisites
- Node.js 20+
- MongoDB (local or MongoDB Atlas)
- A Firebase project with **Authentication** enabled (Email/Password and Google providers)

---

## 2. Setup

### Server (`/server`)
1. Copy `/server/.env.example` to `/server/.env`:
   ```bash
   cd server
   cp .env.example .env
   ```
2. Fill in `MONGODB_URI`, `DB_NAME`, `CLIENT_URL`, and `SEED_ADMIN_EMAIL`.
3. Download your Firebase Service Account JSON from **Firebase Console → Project Settings → Service Accounts → Generate new private key**, and either save it as `server/serviceAccountKey.json` or paste the JSON string into `FIREBASE_SERVICE_ACCOUNT_JSON`.
4. Install dependencies and seed the first admin:
   ```bash
   npm install
   npm run seed
   npm run dev
   ```

### Client (`/client`)
1. Copy `/client/.env.example` to `/client/.env`:
   ```bash
   cd client
   cp .env.example .env
   ```
2. Fill in your Firebase Web App config (`VITE_FIREBASE_*`) and `VITE_API_URL` / `VITE_SOCKET_URL`.
3. Install dependencies and start Vite:
   ```bash
   npm install
   npm run dev
   ```

---

## 3. Production Deployment & TURN Servers
- **Client**: Deploy `/client` to **Vercel** (set `VITE_*` environment variables and configure SPA rewrite to `index.html`).
- **Server**: Deploy `/server` to a Node host that supports persistent WebSockets (e.g. **Render**, **Railway**, **Fly.io**, or a VPS).
- **WebRTC TURN Server**: The client uses Google public STUN servers by default. For students behind strict corporate/university NATs or symmetric firewalls, configure a TURN server (e.g. `coturn`, Metered, or Cloudflare Calls) via `VITE_TURN_URL`, `VITE_TURN_USERNAME`, and `VITE_TURN_CREDENTIAL`.

---

## 4. Testing Checklist
- [ ] **Invite link flow**: Open `/join/:token` while logged out → sign in/register → automatically redirected to `/lobby/:examId`.
- [ ] **Resume after refresh**: Start a fixed-time exam, refresh the browser, and verify the timer resumes with remaining server time and saved answers intact.
- [ ] **Auto-submit**: Let a short fixed-time exam expire and verify the server sweeper / client submits it automatically.
- [ ] **Copy detection**: Press Ctrl/Cmd+C or right-click on question text → blocked and logged as `copy_attempt` on the Admin Live Monitor.
- [ ] **Tab-away timer**: Switch tabs for 10 seconds and return → `tab_hidden` and `tab_returned` with duration logged; `totalAwayMs` updated.
- [ ] **Camera lost**: Disable or stop camera track → blocking overlay appears until restored and `camera_off` violation is logged.
- [ ] **Admin voice**: Click "Talk to student" or "Broadcast to All" on Live Monitor → student hears audio and sees "Teacher is speaking".
- [ ] **Force end**: Click "Force End" on a student tile → student exam terminates immediately and redirects to results.
