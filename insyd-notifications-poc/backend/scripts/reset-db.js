import Database from 'better-sqlite3';
const DB_PATH = process.env.DATABASE_URL || './data/insyd.db';
const db = new Database(DB_PATH);
db.exec('DELETE FROM notifications; DELETE FROM events; DELETE FROM posts; DELETE FROM follows; DELETE FROM users; VACUUM;');
console.log('Database reset.');
