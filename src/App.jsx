import { useState, useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import { io } from 'socket.io-client';
import './App.css';

const API_URL = import.meta.env.VITE_API_URL || '';
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API_URL || window.location.origin;

// Oddiy marker ikon (Leaflet default)
const userIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

function LocationMap({ locations }) {
  const map = useMap();
  useEffect(() => {
    if (locations.length === 0) return;
    const bounds = L.latLngBounds(locations.map((l) => [l.lat, l.lng]));
    map.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
  }, [locations, map]);

  return locations.map((loc) => (
    <Marker key={loc.id} position={[loc.lat, loc.lng]} icon={userIcon}>
      <Tooltip permanent direction="top" offset={[0, -20]} className="map-label">
        {loc.displayName || loc.login}
      </Tooltip>
    </Marker>
  ));
}

function App() {
  const [users, setUsers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [form, setForm] = useState({ login: '', password: '', displayName: '' });
  const [error, setError] = useState('');

  const formatLastSeen = (timestamp) => {
    if (!timestamp) return 'Noma`lum';
    const dt = new Date(timestamp);
    return dt.toLocaleString('uz-UZ', {
      weekday: 'long',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  };

  const lastLocationByUser = useMemo(() => {
    const map = new Map();
    for (const loc of locations) {
      map.set(loc.id, loc);
    }
    return map;
  }, [locations]);

  const fetchUsers = async () => {
    try {
      const res = await fetch(`${API_URL}/api/users`);
      const data = await res.json();
      if (res.ok) setUsers(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchLocations = async () => {
    try {
      const res = await fetch(`${API_URL}/api/location/latest`);
      const data = await res.json();
      if (res.ok) setLocations(data);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    Promise.all([fetchUsers(), fetchLocations()]).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const socket = io(SOCKET_URL);
    socket.on('connect', () => {
      socket.emit('subscribe:locations');
    });
    socket.on('location:update', (loc) => {
      setLocations((prev) => {
        const rest = prev.filter((l) => l.id !== loc.id);
        return [...rest, loc];
      });
    });
    return () => socket.disconnect();
  }, []);

  const createUser = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch(`${API_URL}/api/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Xato');
        return;
      }
      setForm({ login: '', password: '', displayName: '' });
      setShowForm(false);
      fetchUsers();
    } catch (e) {
      setError('Tarmoq xatosi');
    }
  };

  const deleteUser = async (id) => {
    if (!confirm('Haqiqatan ham o\'chirmoqchimisiz?')) return;
    try {
      await fetch(`${API_URL}/api/users/${id}`, { method: 'DELETE' });
      fetchUsers();
      setLocations((prev) => prev.filter((l) => l.id !== id));
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="app">
      <header className="header">
        <button
          className="sidebar-toggle"
          onClick={() => setShowSidebar(!showSidebar)}
          aria-label="Menyu"
        >
          <span className="hamburger" />
          <span className="hamburger" />
          <span className="hamburger" />
        </button>
        <h1>Hodimlar joylashuvi</h1>
        <button onClick={() => { setShowForm(!showForm); setShowSidebar(false); }} className="btn btn-primary">
          + Hodim qo‘shish
        </button>
      </header>

      {showForm && (
        <div className="form-overlay" onClick={() => setShowForm(false)}>
          <form onSubmit={createUser} className="form" onClick={(e) => e.stopPropagation()}>
            <h2>Yangi hodim</h2>
            <input
              placeholder="Login"
              value={form.login}
              onChange={(e) => setForm((f) => ({ ...f, login: e.target.value }))}
              required
            />
            <input
              type="password"
              placeholder="Parol"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              required
            />
            <input
              placeholder="Ism (ixtiyoriy)"
              value={form.displayName}
              onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
            />
            {error && <p className="error">{error}</p>}
            <div className="form-actions">
              <button type="submit">Saqlash</button>
              <button type="button" onClick={() => setShowForm(false)}>
                Bekor
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="content">
        {showSidebar && (
          <div className="sidebar-backdrop" onClick={() => setShowSidebar(false)} aria-hidden />
        )}
        <aside className={`sidebar ${showSidebar ? 'sidebar-open' : ''}`}>
          <button className="sidebar-close" onClick={() => setShowSidebar(false)} aria-label="Yopish">
            ×
          </button>
          <h3>Hodimlar ({users.length})</h3>
          {loading ? (
            <p>Yuklanmoqda...</p>
          ) : (
            <ul>
              {users.map((u) => (
                <li key={u.id}>
                  <span>
                    {u.display_name || u.login}
                    <br />
                    <small>
                      Oxirgi yuborish: {formatLastSeen(lastLocationByUser.get(u.id)?.createdAt)}
                    </small>
                  </span>
                  <button className="btn-sm" onClick={() => deleteUser(u.id)} title="O'chirish">
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <h3>Joylashuvlar (realtime)</h3>
          <ul className="locations-list">
            {locations.map((l) => (
              <li key={l.id}>
                <strong>{l.displayName || l.login}</strong> — {l.lat?.toFixed(5)}, {l.lng?.toFixed(5)}
                <br />
                <small>{formatLastSeen(l.createdAt)}</small>
              </li>
            ))}
          </ul>
        </aside>
        <main className="map-wrap" onClick={() => setShowSidebar(false)}>
          <MapContainer
            center={[41.311, 69.240]}
            zoom={15}
            style={{ height: '100%', width: '100%' }}
            scrollWheelZoom
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <LocationMap locations={locations} />
          </MapContainer>
        </main>
      </div>
    </div>
  );
}

export default App;
