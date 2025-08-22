# Insyd Backend (POC)

**Stack**: Node.js, Express, Socket.io, better-sqlite3

## Run
```
cd backend
npm install
cp .env.example .env
npm run dev
```

## Env
- `PORT=8080`
- `DATABASE_URL=./data/insyd.db`
- `FRONTEND_ORIGIN=http://localhost:5173`

## Demo Requests
- Create users: `POST /users` { username }
- Follow: `POST /follows` { follower_id, followee_id }
- Create post: `POST /posts` { author_id, body }
- List notifications: `GET /notifications?user_id=...`

**Socket.io**: connect with `auth: { userId }` and listen for `notification:new`.
