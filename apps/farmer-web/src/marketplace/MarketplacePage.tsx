import { useEffect, useMemo, useState } from 'react';
import {
  Store,
  Sprout,
  Layers,
  Bug,
  Wrench,
  Droplets,
  Package,
  Plus,
  Minus,
  Trash2,
  Search,
  X,
  ShieldCheck,
  Loader2,
  CheckCircle,
  ShoppingBag,
} from 'lucide-react';
import { PageHeader, Button, EmptyState } from '../components/CommonUI';
import { api, type MarketplaceOrder, type MarketplaceProduct } from '../api';
import { useLanguage } from '../i18n';

type Cart = Record<string, number>;

const CATEGORY_ORDER = ['seeds', 'fertiliser', 'pesticide', 'tools', 'irrigation', 'feed'] as const;

const CATEGORY_META: Record<string, { en: string; hi: string; icon: typeof Sprout }> = {
  seeds: { en: 'Seeds', hi: 'बीज', icon: Sprout },
  fertiliser: { en: 'Fertiliser', hi: 'खाद', icon: Layers },
  pesticide: { en: 'Crop care', hi: 'दवा', icon: Bug },
  tools: { en: 'Tools', hi: 'औजार', icon: Wrench },
  irrigation: { en: 'Irrigation', hi: 'सिंचाई', icon: Droplets },
  feed: { en: 'Cattle feed', hi: 'पशु आहार', icon: Package },
};

export default function MarketplacePage() {
  const { language } = useLanguage();
  const isHindi = language === 'hi';
  const bi = (hi: string, en: string) => (isHindi ? hi : en);

  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [category, setCategory] = useState<'all' | string>('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<Cart>({});
  const [step, setStep] = useState<'shop' | 'pay' | 'done'>('shop');
  const [payConfig, setPayConfig] = useState<{ enabled: boolean; keyId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [payError, setPayError] = useState('');
  const [placed, setPlaced] = useState<MarketplaceOrder | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.marketplace.products();
      setProducts(res.products || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : bi('दुकान खुल नहीं पाई', 'Could not open the shop'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    api.marketplace
      .paymentConfig()
      .then((cfg) => setPayConfig({ enabled: Boolean(cfg.enabled), keyId: cfg.keyId || '' }))
      .catch(() => setPayConfig({ enabled: false, keyId: '' }));
  }, []);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return [p.title, p.description, p.category].some((f) => (f || '').toLowerCase().includes(q));
    });
  }, [products, category, search]);

  const lines = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => {
          const product = products.find((p) => p.id === id);
          return product ? { product, qty } : null;
        })
        .filter((l): l is { product: MarketplaceProduct; qty: number } => l !== null),
    [cart, products],
  );

  const total = lines.reduce((sum, l) => sum + l.product.priceRupees * l.qty, 0);
  const itemCount = lines.reduce((sum, l) => sum + l.qty, 0);

  const add = (p: MarketplaceProduct) => {
    if (p.stock <= 0) return;
    setCart((prev) => {
      const next = Math.min(p.stock, (prev[p.id] || 0) + 1);
      return { ...prev, [p.id]: next };
    });
  };

  const remove = (p: MarketplaceProduct) => {
    setCart((prev) => {
      const qty = (prev[p.id] || 0) - 1;
      const next = { ...prev };
      if (qty <= 0) delete next[p.id];
      else next[p.id] = qty;
      return next;
    });
  };

  const startPayment = async () => {
    if (!lines.length || busy) return;
    setBusy(true);
    setPayError('');
    try {
      const created = await api.marketplace.createOrder(
        lines.map((l) => ({ productId: l.product.id, quantity: l.qty })),
      );
      setPlaced(created.order);
      setStep('pay');

      if (created.devMode || !payConfig?.enabled) {
        // No keys on the server: this is the development checkout page.
        return;
      }

      await openRazorpay(created.order, created.amountPaise, created.keyId || payConfig.keyId);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : bi('भुगतान शुरू नहीं हो पाया', 'Could not start the payment'));
    } finally {
      setBusy(false);
    }
  };

  const loadScript = () =>
    new Promise<boolean>((resolve) => {
      const w = window as Window & { Razorpay?: unknown };
      if (w.Razorpay) return resolve(true);
      const el = document.createElement('script');
      el.src = 'https://checkout.razorpay.com/v1/checkout.js';
      el.onload = () => resolve(true);
      el.onerror = () => resolve(false);
      document.body.appendChild(el);
    });

  const openRazorpay = async (order: MarketplaceOrder, amountPaise: number, keyId: string) => {
    const ready = await loadScript();
    if (!ready) {
      setPayError(bi('भुगतान पेज नहीं खुला। इंटरनेट देखें।', 'The payment page did not load. Check the internet.'));
      return;
    }
    const Razorpay = (window as Window & { Razorpay?: new (o: unknown) => { open: () => void } }).Razorpay;
    if (!Razorpay) return;

    const rzp = new Razorpay({
      key: keyId,
      amount: amountPaise,
      currency: 'INR',
      name: 'KrishiSetu Marketplace',
      description: `${order.orderNo} · ${order.items.length} item${order.items.length === 1 ? '' : 's'}`,
      order_id: order.razorpayOrderId,
      notes: { orderNo: order.orderNo },
      theme: { color: '#15803d' },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const verified = await api.marketplace.verifyOrder({ orderId: order.id, ...response });
          setPlaced(verified.order);
          setStep('done');
          setCart({});
        } catch (err) {
          setPayError(err instanceof Error ? err.message : bi('भुगतान जांच नहीं हो पाई', 'Could not confirm the payment'));
        }
      },
      modal: {
        // The farmer closed the window: the order stays unpaid, and the page
        // says so instead of showing an error as a failure.
        ondismiss: () => {
          setPayError(bi('भुगतान रुक गया। फिर कोशिश करें।', 'Payment cancelled. You can try again.'));
        },
      },
      // A card or bank failure comes back here, not as a thrown error.
      'payment.failed': (response: { error?: { description?: string; reason?: string } }) => {
        setPayError(
          response?.error?.description ||
            response?.error?.reason ||
            bi('भुगतान नहीं हो पाया। दूसरा तरीका आज़माएं।', 'The payment failed. Try another method.'),
        );
      },
    });
    rzp.open();
  };

  const devPay = async () => {
    if (!placed || busy) return;
    setBusy(true);
    setPayError('');
    try {
      const res = await api.marketplace.devPay(placed.id);
      setPlaced(res.order);
      setStep('done');
      setCart({});
    } catch (err) {
      setPayError(err instanceof Error ? err.message : bi('भुगतान पूरा नहीं हुआ', 'The payment did not go through'));
    } finally {
      setBusy(false);
    }
  };

  const categoryPills = [{ id: 'all', label: bi('सब', 'All') }, ...CATEGORY_ORDER.map((c) => ({ id: c, label: CATEGORY_META[c][isHindi ? 'hi' : 'en'] }))];

  return (
    <div className="universal-page-layout mp-page">
      <PageHeader
        title={bi('कृषि बाज़ार', 'Farm marketplace')}
        subtitle={bi('बीज, खाद, औजार और पशु आहार', 'Seeds, fertiliser, tools and cattle feed')}
        icon={<Store size={22} />}
        action={
          step === 'shop' && itemCount > 0 ? (
            <Button variant="primary" size="sm" icon={<ShoppingBag size={15} />} onClick={() => setStep('pay')}>
              {bi('टोकरी', 'Cart')} · {itemCount} · ₹{total.toLocaleString('en-IN')}
            </Button>
          ) : undefined
        }
      />

      {step === 'shop' && (
        <>
          <div className="mp-filter-bar">
            <div className="community-search-container">
              <Search size={16} className="mp-search-icon" />
              <input
                type="search"
                className="community-search-input mp-search"
                style={{ paddingLeft: 42 }}
                placeholder={bi('सामान खोजें', 'Search goods')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label={bi('सामान खोजें', 'Search goods')}
              />
            </div>
            <div className="community-category-bar">
              {categoryPills.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`community-cat-pill ${category === c.id ? 'active' : ''}`}
                  onClick={() => setCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {itemCount > 0 && (
            <div className="mp-cart-strip only-phone">
              <span className="mp-cart-strip-text">
                {itemCount} {bi('सामान', itemCount === 1 ? 'item' : 'items')} · ₹{total.toLocaleString('en-IN')}
              </span>
              <button type="button" className="btn-quiet" onClick={() => setStep('pay')}>
                <ShoppingBag size={14} />
                {bi('टोकरी देखें', 'Go to cart')}
              </button>
            </div>
          )}

          {loading ? (
            <div className="section-card mp-loading">
              <Loader2 size={20} className="animate-spin" />
              <span>{bi('दुकान खुल रही है...', 'Opening the shop...')}</span>
            </div>
          ) : loadError ? (
            <EmptyState
              icon={<Store size={36} />}
              title={bi('दुकान नहीं खुली', 'The shop did not load')}
              message={loadError}
              action={<Button variant="primary" size="sm" onClick={() => void load()}>{bi('फिर कोशिश करें', 'Try again')}</Button>}
            />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={<Store size={36} />}
              title={bi('अभी कोई सामान नहीं', 'No goods yet')}
              message={bi('दुकान में जल्द नया सामान आएगा।', 'New goods will be added soon.')}
            />
          ) : (
            <div className="mp-grid">
              {visible.map((p) => {
                const meta = CATEGORY_META[p.category] || CATEGORY_META.tools;
                const Icon = meta.icon;
                const inCart = cart[p.id] || 0;
                return (
                  <article className="mp-card" key={p.id}>
                    <div className="mp-thumb" aria-hidden>
                      <Icon size={22} />
                    </div>
                    <div className="mp-card-body">
                      <span className="mp-cat">{meta[isHindi ? 'hi' : 'en']}</span>
                      <h3 className="mp-title">{p.title}</h3>
                      {p.description ? <p className="mp-desc">{p.description}</p> : null}
                      <div className="mp-price-row">
                        <strong className="mp-price tabular-nums">₹{p.priceRupees.toLocaleString('en-IN')}</strong>
                        <span className="mp-unit">{p.unit}</span>
                      </div>
                      <div className="mp-card-foot">
                        <span className={`status-pill ${p.stock <= 0 ? 'danger' : p.stock < 5 ? 'warn' : ''}`}>
                          {p.stock <= 0
                            ? bi('खत्म', 'Out of stock')
                            : bi(`${p.stock} बचे`, `${p.stock} left`)}
                        </span>
                        {inCart > 0 ? (
                          <div className="mp-stepper">
                            <button type="button" className="btn-quiet" onClick={() => remove(p)} aria-label={bi('एक हटाएं', 'Remove one')}>
                              <Minus size={13} />
                            </button>
                            <span className="tabular-nums">{inCart}</span>
                            <button type="button" className="btn-quiet" onClick={() => add(p)} aria-label={bi('एक जोड़ें', 'Add one')}>
                              <Plus size={13} />
                            </button>
                          </div>
                        ) : (
                          <button type="button" className="btn-quiet" onClick={() => add(p)} disabled={p.stock <= 0} style={{ minHeight: 36 }}>
                            <Plus size={14} />
                            {bi('जोड़ें', 'Add')}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <p className="mp-footnote">
            {bi('छोटा प्रिंट: दाम में डिलीवरी शामिल नहीं है।', 'Note: delivery is not included in these prices.')}
            {' · '}
            <a href="#/admin">{bi('विक्रेता? एडमिन लॉगिन', 'Seller? Admin login')}</a>
          </p>
        </>
      )}

      {step === 'pay' && (
        <div className="mp-checkout">
          <section className="section-card">
            <div className="section-head">
              <div>
                <h3 className="section-title">{bi('आपकी टोकरी', 'Your cart')}</h3>
                <p className="section-sub">
                  {itemCount} {bi('सामान', itemCount === 1 ? 'item' : 'items')}
                </p>
              </div>
              <button type="button" className="btn-quiet" onClick={() => setStep('shop')}>
                {bi('खरीदारी जारी रखें', 'Keep shopping')}
              </button>
            </div>

            {lines.length === 0 ? (
              <p className="section-sub">{bi('टोकरी खाली है।', 'Your cart is empty.')}</p>
            ) : (
              <div className="row-list">
                {lines.map(({ product, qty }) => (
                  <div className="row-item" key={product.id}>
                    <div className="row-main">
                      <div className="row-title">{product.title}</div>
                      <div className="row-meta">
                        ₹{product.priceRupees.toLocaleString('en-IN')} × {qty} · {product.unit}
                      </div>
                    </div>
                    <div className="row-actions">
                      <div className="mp-stepper">
                        <button type="button" className="btn-quiet" onClick={() => remove(product)} aria-label={bi('एक हटाएं', 'Remove one')}>
                          <Minus size={13} />
                        </button>
                        <span className="tabular-nums">{qty}</span>
                        <button type="button" className="btn-quiet" onClick={() => add(product)} aria-label={bi('एक जोड़ें', 'Add one')}>
                          <Plus size={13} />
                        </button>
                      </div>
                      <button type="button" className="btn-quiet danger" onClick={() => setCart((prev) => { const n = { ...prev }; delete n[product.id]; return n; })} aria-label={bi('हटाएं', 'Remove')}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mp-total-row">
              <span>{bi('कुल', 'Total')}</span>
              <strong className="tabular-nums">₹{total.toLocaleString('en-IN')}</strong>
            </div>
          </section>

          <section className="section-card">
            <div className="section-head">
              <div>
                <h3 className="section-title">{bi('भुगतान', 'Payment')}</h3>
                <p className="section-sub">
                  {payConfig?.enabled
                    ? bi('रेज़रपे टेस्ट मोड', 'Razorpay test mode')
                    : bi('डेवलपमेंट भुगतान पेज', 'Development payment page')}
                </p>
              </div>
              <span className="status-pill">
                <ShieldCheck size={12} style={{ marginRight: 4, verticalAlign: '-2px' }} />
                {payConfig?.enabled ? bi('सुरक्षित', 'Secure') : bi('टेस्ट', 'Test')}
              </span>
            </div>

            {placed && (
              <div className="mp-pay-box">
                <div className="row-item" style={{ borderBottom: 'none', paddingTop: 0 }}>
                  <div className="row-main">
                    <div className="row-title">{placed.orderNo}</div>
                    <div className="row-meta">
                      {bi('आपका ऑर्डर नंबर', 'Your order number')} · {placed.status}
                    </div>
                  </div>
                  <div className="row-actions">
                    <strong className="tabular-nums">₹{placed.amountRupees.toLocaleString('en-IN')}</strong>
                  </div>
                </div>

                {payConfig?.enabled ? (
                  <>
                    <p className="section-sub">
                      {bi(
                        'ऊपर भुगतान विंडो खुल गई है। अगर बंद हो गई हो तो फिर खोलें।',
                        'The payment window opened above. Open it again if it closed.'
                      )}
                    </p>
                    <div className="mp-pay-actions">
                      <Button
                        variant="primary"
                        onClick={() => void openRazorpay(placed, placed.amountPaise, payConfig.keyId)}
                      >
                        {bi('रेज़रपे से भुगतान करें', 'Pay with Razorpay')}
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="section-sub">
                      {bi(
                        'यह टेस्ट पेज है। कोई असली पैसा नहीं कटेगा। सर्वर पर रेज़रपे कुंजी जुड़ते ही असली भुगतान चालू हो जाएगा।',
                        'This is a test page. No real money moves. Real payments start when the Razorpay keys are added to the server.'
                      )}
                    </p>
                    <div className="mp-pay-actions">
                      <Button variant="primary" onClick={() => void devPay()} disabled={busy}>
                        {busy ? bi('भुगतान हो रहा है...', 'Paying...') : bi('टेस्ट भुगतान करें', 'Pay in test mode')}
                      </Button>
                    </div>
                  </>
                )}
                {payError && <p className="mp-error">{payError}</p>}
              </div>
            )}

            {!placed && (
              <div className="mp-pay-actions">
                <Button variant="primary" onClick={() => void startPayment()} disabled={busy || lines.length === 0}>
                  {busy
                    ? bi('कुछ देर...', 'One moment...')
                    : bi(`₹${total.toLocaleString('en-IN')} का भुगतान करें`, `Pay ₹${total.toLocaleString('en-IN')}`)}
                </Button>
              </div>
            )}
            {payError && !placed && <p className="mp-error">{payError}</p>}
          </section>
        </div>
      )}

      {step === 'done' && placed && (
        <section className="section-card mp-done">
          <CheckCircle size={40} className="mp-done-icon" />
          <h2 className="section-title">{bi('ऑर्डर हो गया', 'Order placed')}</h2>
          <p className="section-sub">
            {bi('ऑर्डर नंबर', 'Order number')} <strong>{placed.orderNo}</strong> · ₹
            {placed.amountRupees.toLocaleString('en-IN')}
          </p>
          {placed.note ? <p className="mp-footnote">{placed.note}</p> : null}
          <div className="mp-pay-actions">
            <Button variant="primary" onClick={() => { setStep('shop'); setPlaced(null); }}>
              {bi('और खरीदें', 'Shop again')}
            </Button>
            <button type="button" className="btn-quiet" onClick={() => setStep('pay')}>
              <X size={13} style={{ display: 'none' }} />
              {bi('ऑर्डर देखें', 'See order')}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
