# Insyd Notifications POC — React + Node + SQLite

This repository contains a minimal proof-of-concept implementing the system design.

## Quickstart
1. **Backend**
```
cd backend
npm install
cp .env.example .env
npm run dev
```
2. **Frontend**
```
cd ../frontend
npm install
npm run dev
```
3. Open http://localhost:5173 in two browser tabs, create two users, make A follow B, then post as B. A receives a real-time notification.

## Deploy
- Frontend: Vercel (build `npm run build`, output `dist/`)
- Backend: Render/Railway (set env; expose port). Persist `./data` if possible.

## Notes
- Demo-only auth via Socket.io `auth.userId` and REST `x-user-id` (not enforced, for simplicity)
- SQLite WAL mode enabled for decent concurrency at small scale
