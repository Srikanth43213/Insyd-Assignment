import React, { useEffect, useMemo, useState } from 'react'
import { io } from 'socket.io-client'

const API = import.meta.env.VITE_API || 'http://localhost:8080'

export default function App() {
  const [userId, setUserId] = useState('');
  const [username, setUsername] = useState('');
  const [me, setMe] = useState(null);
  const [otherUserId, setOtherUserId] = useState('');
  const [postBody, setPostBody] = useState('');
  const [notifs, setNotifs] = useState([]);
  const [connected, setConnected] = useState(false);

  const socket = useMemo(() => {
    if (!me) return null;
    return io(API, { auth: { userId: me.id } });
  }, [me]);

  useEffect(() => {
    if (!socket) return;
    socket.on('connected', () => setConnected(true));
    socket.on('notification:new', (n) => {
      setNotifs(prev => [n, ...prev]);
    });
    return () => { socket.disconnect(); }
  }, [socket]);

  async function createUser() {
    const res = await fetch(API + '/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username })
    });
    const data = await res.json();
    if (data.id) { setMe(data); setUserId(data.id); }
  }

  async function follow() {
    await fetch(API + '/follows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ follower_id: me.id, followee_id: otherUserId })
    });
    alert('Followed!');
  }

  async function post() {
    await fetch(API + '/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ author_id: me.id, body: postBody })
    });
    setPostBody('');
  }

  async function loadNotifs() {
    const res = await fetch(API + `/notifications?user_id=${me.id}`);
    const data = await res.json();
    setNotifs(data.items || []);
  }

  return (
    <div style={{ padding: 20, fontFamily: 'sans-serif', maxWidth: 800, margin: '0 auto' }}>
      <h2>Insyd Notifications POC</h2>
      <p style={{ opacity: 0.7 }}>Simple demo: create two users in two tabs. Make A follow B, then B posts. A gets a real-time notification.</p>

      <section style={{ border: '1px solid #ddd', padding: 12, borderRadius: 8, marginBottom: 16 }}>
        <h3>1) Create / Use a User</h3>
        <input placeholder="username" value={username} onChange={e=>setUsername(e.target.value)} />
        <button onClick={createUser}>Create User</button>
        {me && <div>My ID: <code>{me.id}</code> | Username: <b>{me.username}</b> | WS: {connected ? 'connected' : '…'}</div>}
      </section>

      <section style={{ border: '1px solid #ddd', padding: 12, borderRadius: 8, marginBottom: 16 }}>
        <h3>2) Follow Someone</h3>
        <input placeholder="other user id" value={otherUserId} onChange={e=>setOtherUserId(e.target.value)} />
        <button onClick={follow} disabled={!me}>Follow</button>
      </section>

      <section style={{ border: '1px solid #ddd', padding: 12, borderRadius: 8, marginBottom: 16 }}>
        <h3>3) Create Post</h3>
        <textarea placeholder="say something" value={postBody} onChange={e=>setPostBody(e.target.value)} rows={3} style={{ width: '100%' }} />
        <button onClick={post} disabled={!me || !postBody}>Post</button>
      </section>

      <section style={{ border: '1px solid #ddd', padding: 12, borderRadius: 8 }}>
        <h3>4) Notifications</h3>
        <button onClick={loadNotifs} disabled={!me}>Load History</button>
        <ul>
          {notifs.map(n => (
            <li key={n.id} style={{ margin: '8px 0' }}>
              <div><b>{n.actor || 'someone'}</b> — {n.summary}</div>
              <div style={{ fontSize: 12, opacity: 0.6 }}>{new Date(n.created_at).toLocaleString()}</div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
