import { useEffect, useState } from 'react';
import {
  Store,
  LogOut,
  Plus,
  Trash2,
  Loader2,
  PackagePlus,
  ShieldCheck,
  Sprout,
  Layers,
  Bug,
  Wrench,
  Droplets,
  Package,
} from 'lucide-react';
import { adminMarketplace, clearAdminToken, readAdminToken, saveAdminToken, type MarketplaceOrder, type MarketplaceProduct } from '../api';

const CATEGORIES = ['seeds', 'fertiliser', 'pesticide', 'tools', 'irrigation', 'feed'] as const;
const CATEGORY_LABELS: Record<string, string> = {
  seeds: 'Seeds',
  fertiliser: 'Fertiliser',
  pesticide: 'Crop care',
  tools: 'Tools',
  irrigation: 'Irrigation',
  feed: 'Cattle feed',
};
const CATEGORY_ICONS: Record<string, typeof Sprout> = {
  seeds: Sprout,
  fertiliser: Layers,
  pesticide: Bug,
  tools: Wrench,
  irrigation: Droplets,
  feed: Package,
};

export default function AdminPage() {
  const [token, setToken] = useState(() => readAdminToken());
  const [password, setPassword] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [defaultPassword, setDefaultPassword] = useState(false);

  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('seeds');
  const [price, setPrice] = useState('');
  const [unit, setUnit] = useState('per unit');
  const [stock, setStock] = useState('10');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [p, o] = await Promise.all([adminMarketplace.products(), adminMarketplace.orders()]);
      setProducts(p.products || []);
      setOrders(o.orders || []);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not load the shop';
      if ((err as { status?: number }).status === 401) {
        clearAdminToken();
        setToken('');
        setLoginError('Your admin session ended. Sign in again.');
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) void loadAll();
  }, [token]);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signingIn) return;
    setSigningIn(true);
    setLoginError('');
    try {
      const res = await adminMarketplace.login(password);
      saveAdminToken(res.token);
      setToken(res.token);
      setDefaultPassword(Boolean(res.defaultPassword));
      setPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Could not sign in');
    } finally {
      setSigningIn(false);
    }
  };

  const signOut = () => {
    clearAdminToken();
    setToken('');
    setProducts([]);
    setOrders([]);
    setNotice('');
  };

  const addProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await adminMarketplace.createProduct({
        title: title.trim(),
        category,
        priceRupees: Number(price),
        unit: unit.trim() || 'per unit',
        stock: Number(stock) || 0,
        description: description.trim(),
      });
      setTitle('');
      setPrice('');
      setDescription('');
      setStock('10');
      setNotice('Product added to the shop.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the product');
    } finally {
      setSaving(false);
    }
  };

  const seedDemo = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await adminMarketplace.seedDemo();
      setNotice(res.message);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add demo products');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p: MarketplaceProduct) => {
    try {
      await adminMarketplace.updateProduct(p.id, { active: p.active === false });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the product');
    }
  };

  const removeProduct = async (p: MarketplaceProduct) => {
    if (!window.confirm(`Remove "${p.title}" from the shop?`)) return;
    try {
      await adminMarketplace.deleteProduct(p.id);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the product');
    }
  };

  if (!token) {
    return (
      <div className="admin-auth">
        <form className="section-card admin-card" onSubmit={signIn}>
          <div className="admin-brand">
            <span className="admin-mark" aria-hidden>
              <Store size={20} />
            </span>
            <div>
              <h1 className="section-title">Shop admin</h1>
              <p className="section-sub">KrishiSetu marketplace</p>
            </div>
          </div>

          <label className="admin-field">
            <span>Admin password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              placeholder="Enter the admin password"
            />
          </label>

          {loginError && <p className="mp-error">{loginError}</p>}

          <button type="submit" className="primary-button" disabled={signingIn}>
            {signingIn ? 'Signing in...' : 'Sign in'}
          </button>

          <p className="admin-hint">
            <ShieldCheck size={13} /> Only the shop owner has this password. Farmers never see this page.
          </p>
          {defaultPassword && (
            <p className="admin-hint">This server has no ADMIN_PASSWORD set, so the development password was used.</p>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <header className="admin-header">
        <div className="admin-brand">
          <span className="admin-mark" aria-hidden>
            <Store size={20} />
          </span>
          <div>
            <h1 className="section-title">Shop admin</h1>
            <p className="section-sub">KrishiSetu marketplace</p>
          </div>
        </div>
        <div className="admin-header-actions">
          <a className="btn-quiet" href="#/marketplace">
            See the shop
          </a>
          <button type="button" className="btn-quiet" onClick={signOut}>
            <LogOut size={13} /> Sign out
          </button>
        </div>
      </header>

      {notice && <p className="admin-notice">{notice}</p>}
      {error && <p className="mp-error">{error}</p>}

      <div className="admin-grid">
        <section className="section-card">
          <div className="section-head">
            <div>
              <h2 className="section-title">Add a product</h2>
              <p className="section-sub">It shows in the farmer shop as soon as you save it</p>
            </div>
          </div>

          <form className="alert-form" onSubmit={addProduct}>
            <label className="admin-span-2">
              <span>Name</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. HD-2967 Wheat Seed (10 kg)" maxLength={120} />
            </label>
            <label>
              <span>Category</span>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Price ₹</span>
              <input type="number" min="1" step="1" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required placeholder="540" />
            </label>
            <label>
              <span>Unit</span>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="per 10 kg bag" maxLength={24} />
            </label>
            <label>
              <span>Stock</span>
              <input type="number" min="0" step="1" value={stock} onChange={(e) => setStock(e.target.value)} />
            </label>
            <label className="admin-span-2">
              <span>Short note (optional)</span>
              <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={400} placeholder="What it is used for, and any safety note" />
            </label>
            <div className="alert-form-actions">
              <button type="submit" className="primary-button" disabled={saving}>
                <Plus size={14} /> {saving ? 'Saving...' : 'Add product'}
              </button>
            </div>
          </form>

          <div className="admin-seed">
            <button type="button" className="btn-quiet" onClick={() => void seedDemo()} disabled={saving}>
              <PackagePlus size={14} /> Add demo products
            </button>
            <span className="section-sub">14 starter goods across all six categories. Adds them once.</span>
          </div>
        </section>

        <section className="section-card">
          <div className="section-head">
            <div>
              <h2 className="section-title">Products</h2>
              <p className="section-sub">{products.length} in the shop</p>
            </div>
            <button type="button" className="btn-quiet" onClick={() => void loadAll()} disabled={loading}>
              {loading ? <Loader2 size={13} className="animate-spin" /> : null} Refresh
            </button>
          </div>

          {products.length === 0 ? (
            <p className="section-sub">No products yet. Add one, or load the demo products.</p>
          ) : (
            <div className="row-list">
              {products.map((p) => {
                const Icon = CATEGORY_ICONS[p.category] || Package;
                return (
                  <div className="row-item" key={p.id}>
                    <div className="row-main">
                      <div className="row-title">
                        <Icon size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                        {p.title}
                      </div>
                      <div className="row-meta">
                        {CATEGORY_LABELS[p.category] || p.category} · ₹{p.priceRupees.toLocaleString('en-IN')} {p.unit}
                        {p.active === false ? ' · hidden' : ''}
                      </div>
                    </div>
                    <div className="row-actions">
                      <span className={`status-pill ${p.stock <= 0 ? 'danger' : p.stock < 5 ? 'warn' : ''}`}>{p.stock} left</span>
                      <button type="button" className="btn-quiet" onClick={() => void toggleActive(p)}>
                        {p.active === false ? 'Show' : 'Hide'}
                      </button>
                      <button type="button" className="btn-quiet danger" onClick={() => void removeProduct(p)} aria-label={`Remove ${p.title}`}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="section-card admin-orders">
          <div className="section-head">
            <div>
              <h2 className="section-title">Orders</h2>
              <p className="section-sub">Every order placed in the shop, newest first</p>
            </div>
          </div>

          {orders.length === 0 ? (
            <p className="section-sub">No order yet.</p>
          ) : (
            <div className="row-list">
              {orders.map((o) => (
                <div className="row-item" key={o.id}>
                  <div className="row-main">
                    <div className="row-title">{o.orderNo}</div>
                    <div className="row-meta">
                      {o.items.map((i) => `${i.title} × ${i.quantity}`).join(', ')}
                    </div>
                  </div>
                  <div className="row-actions">
                    <strong className="tabular-nums">₹{o.amountRupees.toLocaleString('en-IN')}</strong>
                    <span className={`status-pill ${o.status === 'paid' ? '' : o.status === 'failed' ? 'danger' : 'warn'}`}>{o.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
