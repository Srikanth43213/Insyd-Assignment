import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import Database from 'better-sqlite3';
import { nanoid } from 'nanoid';

const PORT = process.env.PORT || 8080;
const DB_PATH = process.env.DATABASE_URL || './data/insyd.db';
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

// --- DB ---
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

// Schema
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS follows (
  follower_id TEXT NOT NULL,
  followee_id TEXT NOT NULL,
  PRIMARY KEY (follower_id, followee_id)
);
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  verb TEXT NOT NULL,
  object_id TEXT,
  object_type TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unread',
  actor_username TEXT,
  summary TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_follows_followee ON follows(followee_id);
`);

// --- App ---
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: FRONTEND_ORIGIN, methods: ['GET','POST'] }
});

app.use(helmet());
app.use(cors({ origin: FRONTEND_ORIGIN }));
app.use(express.json());

// Demo auth: read x-user-id header (DO NOT use in prod)
app.use((req, _res, next) => {
  req.userId = req.header('x-user-id') || null;
  next();
});

// Helpers
const nowISO = () => new Date().toISOString();
const insertUser = db.prepare('INSERT INTO users (id, username) VALUES (?, ?)');
const getUserById = db.prepare('SELECT * FROM users WHERE id = ?');
const getUserByUsername = db.prepare('SELECT * FROM users WHERE username = ?');
const insertFollow = db.prepare('INSERT OR IGNORE INTO follows (follower_id, followee_id) VALUES (?, ?)');
const followersOf = db.prepare('SELECT follower_id FROM follows WHERE followee_id = ?');
const insertPost = db.prepare('INSERT INTO posts (id, author_id, body, created_at) VALUES (?, ?, ?, ?)');
const insertEvent = db.prepare('INSERT INTO events (id, actor_id, verb, object_id, object_type, created_at) VALUES (?, ?, ?, ?, ?, ?)');
const insertNotif = db.prepare('INSERT INTO notifications (id, user_id, event_id, status, actor_username, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
const listNotifs = db.prepare('SELECT * FROM notifications WHERE user_id = ? AND created_at < ? ORDER BY created_at DESC LIMIT ?');

function fanoutAndEmit({ actorId, verb, objectId, objectType, createdAt, summary }) {
  const evId = nanoid();
  insertEvent.run(evId, actorId, verb, objectId || null, objectType || null, createdAt);

  const actor = getUserById.get(actorId);
  const followers = followersOf.all(actorId).map(r => r.follower_id);

  // Also notify owner of content if needed (e.g., someone comments on your post)
  // For POC simplicity, we just notify followers of actor.
  const recipients = new Set(followers);

  for (const uid of recipients) {
    const nid = nanoid();
    insertNotif.run(nid, uid, evId, 'unread', actor?.username || 'someone', summary, createdAt);
    io.to(`user:${uid}`).emit('notification:new', {
      id: nid,
      event_id: evId,
      actor: actor?.username || 'someone',
      summary,
      created_at: createdAt
    });
  }
}

// Routes
app.post('/users', (req, res) => {
  const { username } = req.body || {};
  if (!username) return res.status(400).json({ error: 'username required' });
  const id = nanoid();
  try {
    insertUser.run(id, username);
    res.json({ id, username });
  } catch (e) {
    if (String(e).includes('UNIQUE')) return res.status(409).json({ error: 'username taken' });
    res.status(500).json({ error: 'failed to create user' });
  }
});

app.post('/follows', (req, res) => {
  const { follower_id, followee_id } = req.body || {};
  if (!follower_id || !followee_id) return res.status(400).json({ error: 'follower_id and followee_id required' });
  insertFollow.run(follower_id, followee_id);
  res.json({ ok: true });
});

app.post('/posts', (req, res) => {
  const { author_id, body } = req.body || {};
  if (!author_id || !body) return res.status(400).json({ error: 'author_id and body required' });
  const id = nanoid();
  const created_at = nowISO();
  insertPost.run(id, author_id, body, created_at);

  const author = getUserById.get(author_id);
  fanoutAndEmit({
    actorId: author_id,
    verb: 'post_created',
    objectId: id,
    objectType: 'post',
    createdAt: created_at,
    summary: `${author?.username || 'Someone'} posted: ${body.slice(0, 60)}`
  });
  res.json({ id, author_id, body, created_at });
});

app.get('/notifications', (req, res) => {
  const { user_id, limit = 20, cursor } = req.query;
  if (!user_id) return res.status(400).json({ error: 'user_id required' });
  const cur = cursor || new Date().toISOString();
  const rows = listNotifs.all(user_id, cur, Number(limit));
  const nextCursor = rows.length ? rows[rows.length - 1].created_at : null;
  res.json({ items: rows, nextCursor });
});

// WebSockets
io.on('connection', (socket) => {
  const userId = socket.handshake.auth?.userId;
  if (!userId) {
    socket.disconnect(true);
    return;
  }
  socket.join(`user:${userId}`);
  socket.emit('connected', { ok: true });
  socket.on('disconnect', () => {});
});

server.listen(PORT, () => {
  console.log('Server listening on', PORT);
});
