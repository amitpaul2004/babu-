import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, Check, Clock3, MapPin, Phone, Scissors, ShieldCheck, Sparkles, X } from 'lucide-react';

type Service = {
  id: string;
  _id?: string;
  name: string;
  description: string;
  price: number;
  durationMinutes: number;
  category: string;
  imageUrl?: string;
  active?: boolean;
  displayOrder?: number;
};

type Booking = {
  id: string;
  reference: string;
  customerName: string;
  customerPhone: string;
  startAt: string;
  endAt: string;
  totalPrice: number;
  totalDuration: number;
  status: string;
  customTimeRequest: boolean;
  removedFromList?: boolean;
  services: { serviceNameSnapshot: string; priceSnapshot: number; durationSnapshot?: number }[];
};

const SERVICE_COVER_PHOTOS: Record<string, string> = {
  haircut: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=800&q=80',
  beard: 'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=800&q=80',
  facial: 'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=800&q=80',
  skincare: 'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=800&q=80',
  spa: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=800&q=80',
  color: 'https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&w=800&q=80',
  combo: 'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=800&q=80',
  grooming: 'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=800&q=80'
};

const fallbackImages = [
  'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=800&q=80'
];

const previewPhotos = [
  'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=800&q=80'
];

function getServiceFallback(name: string, index = 0) {
  const n = (name || '').toLowerCase();
  if (n.includes('spa')) return SERVICE_COVER_PHOTOS.spa;
  if (n.includes('color') || n.includes('dye') || n.includes('highlight')) return SERVICE_COVER_PHOTOS.color;
  if (n.includes('combo') || n.includes('grooming') || n.includes('package')) return SERVICE_COVER_PHOTOS.combo;
  if (n.includes('beard') || n.includes('shave') || n.includes('mustache')) return SERVICE_COVER_PHOTOS.beard;
  if (n.includes('facial') || n.includes('skin') || n.includes('cleanse')) return SERVICE_COVER_PHOTOS.facial;
  if (n.includes('hair') || n.includes('cut') || n.includes('fade')) return SERVICE_COVER_PHOTOS.haircut;
  return fallbackImages[index % fallbackImages.length];
}

function resolveServiceImage(service: { name?: string; imageUrl?: string }, index = 0) {
  const img = service.imageUrl;
  if (img &&
      !img.includes('photo-hair') &&
      !img.includes('photo-grooming') &&
      !img.includes('photo-4')) {
    return img;
  }
  return getServiceFallback(service.name || '', index);
}

const money = (n: number) => `₹${n.toLocaleString('en-IN')}`;

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Unable to complete that request.');
  return data as T;
}

function Brand() {
  return (
    <Link to="/" className="brand">
      <span className="brand-mark"><i className="bi bi-scissors" style={{ fontSize: 18 }}></i></span>
      <span>Fredo <i>All of The</i><small>MEN’S SALON &amp; GROOMING</small></span>
    </Link>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const [notices, setNotices] = useState<any[]>([]);
  const [show, setShow] = useState(false);

  useEffect(() => {
    let visitor = localStorage.getItem('fredo_visitor_id');
    if (!visitor) {
      visitor = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
      localStorage.setItem('fredo_visitor_id', visitor);
    }
    api<any[]>(`/announcements?visitorId=${encodeURIComponent(visitor)}`).then(setNotices).catch(() => {});
  }, []);

  async function markRead(id: string) {
    const visitor = localStorage.getItem('fredo_visitor_id') || '';
    try {
      await api(`/announcements/${id}/read`, { method: 'POST', body: JSON.stringify({ visitorId: visitor }) });
      setNotices(items => items.map(n => n.id === id ? { ...n, read: true } : n));
    } catch {}
  }

  return (
    <header className="header">
      <button className="icon-button mobile-menu" aria-label="Toggle navigation" onClick={() => setOpen(!open)}>
        {open ? <i className="bi bi-x-lg"></i> : <i className="bi bi-list" style={{ fontSize: 20 }}></i>}
      </button>
      <Brand />
      <nav className={open ? 'nav nav-open' : 'nav'}>
        {[
          ['Home', '/'],
          ['Services', '/services'],
          ['Gallery', '/gallery'],
          ['Booking', '/booking'],
          ['Profile', '/profile']
        ].map(([label, path]) => (
          <NavLink key={path} to={path} onClick={() => setOpen(false)}>
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="head-actions">
        <button className="icon-button notification-trigger" aria-label="Announcements" onClick={() => setShow(!show)}>
          <i className="bi bi-bell" style={{ fontSize: 17 }}></i>
          {notices.some(n => !n.read) && <span className="notify-dot" />}
        </button>
        <Link className="icon-button profile-link" to="/profile" aria-label="Salon profile">
          <i className="bi bi-person" style={{ fontSize: 18 }}></i>
        </Link>
      </div>
      {show && (
        <div className="notice-pop">
          <b>Salon announcements</b>
          {notices.length ? (
            notices.map(n => (
              <article key={n.id} className={n.read ? 'read' : ''}>
                <strong>{n.title}</strong>
                <p>{n.message}</p>
                {!n.read && <button className="text-link" onClick={() => markRead(n.id)}>Mark as read</button>}
              </article>
            ))
          ) : (
            <p>No new announcements.</p>
          )}
        </div>
      )}
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <Brand />
      <p>Style, care and confidence.</p>
      <div className="foot-links">
        <Link to="/services">Services</Link>
        <Link to="/gallery">Gallery</Link>
        <Link to="/booking">Book a visit</Link>
        <Link to="/profile">Contact</Link>
        <Link to="/admin">Admin</Link>
      </div>
      <small>© {new Date().getFullYear()} Fredo All of The. Made for a considered grooming experience.</small>
    </footer>
  );
}

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main>{children}</main>
      <Footer />
      <MobileNav />
    </>
  );
}

function MobileNav() {
  return (
    <nav className="mobile-nav">
      {[
        ['Home', '/', 'bi-house'],
        ['Book', '/booking', 'bi-calendar-check'],
        ['Services', '/services', 'bi-scissors'],
        ['Gallery', '/gallery', 'bi-images'],
        ['Profile', '/profile', 'bi-person']
      ].map(([n, p, icon]) => (
        <NavLink key={p} to={p}>
          <span><i className={`bi ${icon}`}></i></span>
          {n}
        </NavLink>
      ))}
    </nav>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <div className="eyebrow">{children}</div>;
}

function Title({ eyebrow, title, copy }: { eyebrow: string; title: React.ReactNode; copy?: string }) {
  return (
    <div className="page-title">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h1>{title}</h1>
      {copy && <p>{copy}</p>}
      <span className="gold-rule" />
    </div>
  );
}

function useServices() {
  const [services, setServices] = useState<Service[]>([]);
  useEffect(() => {
    api<Service[]>('/services')
      .then(x =>
        setServices(
          x.map((s, i) => ({
            ...s,
            id: s.id || (s as any)._id,
            imageUrl: resolveServiceImage(s, i)
          }))
        )
      )
      .catch(() => {});
  }, []);
  return services;
}

function ServiceCard({ service, compact = false }: { service: Service; compact?: boolean }) {
  const serviceId = service.id || (service as any)._id;
  const imageSrc = resolveServiceImage(service, 0);
  return (
    <article className={`service-card ${compact ? 'compact' : ''}`}>
      <div className="service-photo">
        <img
          loading="lazy"
          src={imageSrc}
          alt={`${service.name} at Fredo salon`}
          onError={e => {
            (e.target as HTMLImageElement).src = getServiceFallback(service.name, 0);
          }}
        />
        <span className="photo-number">01</span>
      </div>
      <div className="service-info">
        <div className="service-meta">
          <span className="eyebrow">{service.category.replace('_', ' ')}</span>
          <span className="duration"><Clock3 size={14} />{service.durationMinutes} min</span>
        </div>
        <h3>{service.name}</h3>
        <p>{service.description}</p>
        <div className="service-bottom">
          <strong>{money(service.price)}</strong>
          <Link className="text-link" to={`/booking?service=${serviceId}`}>
            Reserve <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </article>
  );
}

function Home() {
  const services = useServices();
  return (
    <Layout>
      <section className="hero">
        <img className="hero-image" src={fallbackImages[0]} alt="Premium barber chair and grooming studio" />
        <div className="hero-shade" />
        <div className="hero-content">
          <Eyebrow>Haircut&nbsp; · &nbsp;Beard&nbsp; · &nbsp;Skincare</Eyebrow>
          <h1>Look sharp.<br />Feel <em>confident.</em></h1>
          <p>A modern men’s salon for considered cuts, precise grooming and a little time for yourself.</p>
          <div className="button-row">
            <Link className="button primary" to="/booking"><CalendarDays size={18} />Book appointment</Link>
            <Link className="button outline" to="/services">Explore services <ArrowRight size={17} /></Link>
          </div>
          <div className="hero-caption"><span /> Thoughtful grooming, every time</div>
        </div>
        <div className="hero-vertical">FREDO ALL OF THE — EST. FOR YOUR STYLE</div>
      </section>
      <section className="value-strip">
        <div><i className="bi bi-scissors" style={{ fontSize: 20 }}></i><span>Experienced<br />stylists</span></div>
        <div><Sparkles /><span>Premium<br />experience</span></div>
        <div><ShieldCheck /><span>Quality<br />products</span></div>
        <div><Clock3 /><span>Time made<br />for you</span></div>
      </section>
      <section className="section-wrap">
        <div className="section-heading">
          <div><Eyebrow>Our edit</Eyebrow><h2>Signature <em>services</em></h2></div>
          <Link className="text-link" to="/services">View all services <ArrowRight size={16} /></Link>
        </div>
        <div className="service-grid">
          {services.slice(0, 3).map(s => <ServiceCard key={s.id || (s as any)._id} service={s} />)}
        </div>
      </section>
      <section className="about-band">
        <img src={fallbackImages[5]} alt="A calm, warm salon interior" />
        <div>
          <Eyebrow>The Fredo experience</Eyebrow>
          <h2>Good grooming.<br /><em>Good energy.</em></h2>
          <p>We believe the right cut is personal. Our team takes the time to understand your style and make every visit feel easy.</p>
          <Link className="text-link" to="/profile">Meet your salon <ArrowRight size={16} /></Link>
        </div>
      </section>
      <section className="section-wrap gallery-preview">
        <div className="section-heading">
          <div><Eyebrow>Selected work</Eyebrow><h2>Details make <em>the look.</em></h2></div>
          <Link className="text-link" to="/gallery">Explore gallery <ArrowRight size={16} /></Link>
        </div>
        <div className="preview-grid">
          {previewPhotos.map((src, i) => (
            <img
              key={src + i}
              src={src}
              alt={`Salon grooming work ${i + 1}`}
              loading="lazy"
              onError={e => {
                (e.target as HTMLImageElement).src = fallbackImages[i % fallbackImages.length];
              }}
            />
          ))}
        </div>
      </section>
      <section className="booking-cta">
        <Eyebrow>Your chair is waiting</Eyebrow>
        <h2>Make time for <em>yourself.</em></h2>
        <Link className="button primary" to="/booking">Book your visit <ArrowRight size={17} /></Link>
      </section>
    </Layout>
  );
}

function Services() {
  const services = useServices();
  const [filter, setFilter] = useState('All');
  const cats = ['All', 'Hair', 'Beard', 'Skincare', 'Color', 'Combo'];
  const shown = services.filter(s =>
    filter === 'All' ||
    (filter === 'Hair' ? s.category === 'HAIR' :
     filter === 'Beard' ? s.category === 'BEARD' :
     filter === 'Skincare' ? s.category === 'SKINCARE' :
     filter === 'Color' ? s.category === 'COLOR' :
     s.category === 'COMBO')
  );
  return (
    <Layout>
      <div className="inner-page">
        <Title eyebrow="The service menu" title={<>Grooming, <em>considered.</em></>} copy="Expert care, modern style and a refreshing experience — all in one place." />
        <div className="filter-row">
          {cats.map(c => (
            <button className={`filter-chip ${filter === c ? 'selected' : ''}`} onClick={() => setFilter(c)} key={c}>
              {c}
            </button>
          ))}
        </div>
        <div className="service-list">
          {shown.map(s => <ServiceCard key={s.id || (s as any)._id} service={s} compact />)}
        </div>
      </div>
    </Layout>
  );
}

function Gallery() {
  const [items, setItems] = useState<any[]>([]);
  const [category, setCategory] = useState('ALL');
  const [lightbox, setLightbox] = useState<any>(null);

  useEffect(() => {
    api<any[]>('/gallery').then(setItems).catch(() => {});
  }, []);

  const cats = ['ALL', 'HAIRCUT', 'BEARD_STYLING', 'FACIAL', 'HAIR_SPA', 'HAIR_COLOR', 'OTHER'];
  const shown = items.filter(i => category === 'ALL' || i.category === category);

  return (
    <Layout>
      <div className="inner-page">
        <Title eyebrow="The gallery" title={<>Styles, cuts &amp;<br /><em>transformations.</em></>} copy="A glimpse of the work, the craft and the details in between." />
        <div className="filter-row">
          {cats.map(c => (
            <button onClick={() => setCategory(c)} className={`filter-chip ${category === c ? 'selected' : ''}`} key={c}>
              {c === 'ALL' ? 'All' : c.replace('_', ' ')}
            </button>
          ))}
        </div>
        {shown.length ? (
          <div className="gallery-grid">
            {shown.map(i => (
              <button key={i.id || i._id} className="gallery-tile" onClick={() => setLightbox(i)}>
                <img src={i.imageUrl} loading="lazy" alt={i.caption || i.category} />
                <span>{i.caption || i.category.replace('_', ' ')}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <Scissors />
            <h3>{items.length ? 'No photos in this category yet' : 'The gallery is taking shape.'}</h3>
            <p>Check back soon for new work from the Fredo team.</p>
          </div>
        )}
      </div>
      {lightbox && (
        <div className="lightbox" onClick={() => setLightbox(null)}>
          <button aria-label="Close image"><X /></button>
          <img src={lightbox.imageUrl} alt={lightbox.caption} />
          <p>{lightbox.caption}</p>
        </div>
      )}
    </Layout>
  );
}

function Profile() {
  const [s, setS] = useState<any>({});
  const [showMapModal, setShowMapModal] = useState(false);
  useEffect(() => {
    api<any>('/settings').then(setS).catch(() => {});
  }, []);

  // directionsMapUrl: admin's custom link used for "Get Directions" / "Open in App"
  const directionsMapUrl = s.mapUrl?.trim() || (() => {
    const q = encodeURIComponent(s.address && s.address !== 'Address to be added' ? s.address : 'Fredo Salon');
    return `https://www.google.com/maps/dir/?api=1&destination=${q}`;
  })();

  // embedMapUrl priority:
  //   1. mapEmbedUrl  — proper Google Maps embed src (from Share → Embed a map)
  //   2. address      — fallback generic embed via address text
  const embedMapUrl = (() => {
    const embed = s.mapEmbedUrl?.trim();
    if (embed) return embed;
    const q = encodeURIComponent(s.address && s.address !== 'Address to be added' ? s.address : 'Fredo Salon');
    return `https://maps.google.com/maps?q=${q}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  })();

  return (
    <Layout>
      <div className="inner-page">
        <section className="profile-hero">
          <div className="owner-image">
            <img src={s.ownerImageUrl || fallbackImages[2]} alt="Salon owner portrait placeholder" />
          </div>
          <div>
            <Eyebrow>Meet the owner</Eyebrow>
            <h1>{s.ownerName || 'Your salon, your style.'}</h1>
            <h3>Founder &amp; Head Stylist</h3>
            <p>{s.ownerBio || 'Thoughtful grooming begins with listening. The Fredo team is here to help you find a style that feels like you.'}</p>
            <div className="social-row">
              {s.instagramUrl && <a href={s.instagramUrl} target="_blank" rel="noreferrer"><i className="bi bi-instagram" /> Instagram</a>}
              {s.facebookUrl && <a href={s.facebookUrl} target="_blank" rel="noreferrer"><i className="bi bi-facebook" /> Facebook</a>}
              {s.whatsappUrl && <a href={s.whatsappUrl} target="_blank" rel="noreferrer"><i className="bi bi-whatsapp" /> WhatsApp</a>}
              {s.contactPhone && <a href={`tel:${s.contactPhone}`}><i className="bi bi-telephone-fill" /> Call the salon</a>}
            </div>
          </div>
        </section>
        <section className="contact-panel">
          <div>
            <Eyebrow>Visit Fredo</Eyebrow>
            <h2>Come as you are.<br /><em>Leave feeling sharp.</em></h2>
            <p><MapPin /> {s.address || 'Salon address to be added'}</p>
            <p><Phone /> {s.contactPhone || 'Contact number to be added'}</p>
            <div className="hours-card">
              <h3>Opening hours</h3>
              {Object.entries(s.openingHours || {}).map(([day, hour]: [string, any]) => (
                <p key={day}>{day}<span>{hour.closed ? 'Closed' : `${hour.open} - ${hour.close}`}</span></p>
              ))}
            </div>
          </div>
          <div className="map-card interactive-map-preview">
            <div className="map-embed-container">
              <iframe
                title="Google Maps Location"
                src={embedMapUrl}
                width="100%"
                height="100%"
                style={{ border: 0, filter: 'contrast(1.05) saturate(1.1)' }}
                allowFullScreen={true}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
              <div className="map-overlay-bar">
                <button
                  type="button"
                  className="interactive-directions-btn"
                  onClick={() => setShowMapModal(true)}
                >
                  <MapPin size={15} /> Open Interactive Map &amp; Route
                </button>
                <a
                  className="interactive-directions-link"
                  href={directionsMapUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Directions in App <ArrowRight size={13} />
                </a>
              </div>
            </div>
          </div>
        </section>
        <section className="philosophy">
          <Eyebrow>Our philosophy</Eyebrow>
          <h2>Style is personal.<br /><em>Care should be too.</em></h2>
          <p>Fredo All of The is a modern men’s salon focused on style, grooming and self-care. Clean cuts, precise work and a comfortable experience — with every visit.</p>
        </section>
      </div>

      {showMapModal && (
        <div className="modal-backdrop" onClick={() => setShowMapModal(false)}>
          <div className="confirm-modal interactive-map-modal" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowMapModal(false)} aria-label="Close modal">
              <X />
            </button>
            <div className="map-modal-header">
              <div>
                <Eyebrow>Navigation &amp; Directions</Eyebrow>
                <h2>Fredo Salon Location</h2>
                <p>{s.address || 'Interactive salon directions map'}</p>
              </div>
              <a
                href={directionsMapUrl}
                target="_blank"
                rel="noreferrer"
                className="button primary"
                style={{ minHeight: '38px', padding: '0 16px', fontSize: '11px' }}
              >
                Open in Google Maps App <ArrowRight size={14} />
              </a>
            </div>
            <div className="map-modal-iframe-wrap">
              <iframe
                title="Full Google Maps View"
                src={embedMapUrl}
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen={true}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

function Booking() {
  const overlapWarning = 'This time slot is unavailable because another appointment overlaps with your selected time. Please choose another time or date.';
  const services = useServices();
  const [query] = useSearchParams();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [custom, setCustom] = useState(false);
  const [slots, setSlots] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<Booking | null>(null);

  useEffect(() => {
    const id = query.get('service');
    if (id && id !== 'undefined' && id !== 'null') {
      setSelected([id]);
    }
  }, [query]);

  const getServiceId = (s: Service) => s.id || (s as any)._id || '';
  const active = services.filter(s => selected.includes(getServiceId(s)));
  const duration = active.reduce((n, s) => n + s.durationMinutes, 0);
  const price = active.reduce((n, s) => n + s.price, 0);

  useEffect(() => {
    if (date && selected.length) {
      api<{ slots: string[] }>(`/availability?date=${date}&serviceIds=${selected.join(',')}`)
        .then(x => setSlots(x.slots))
        .catch(e => setError(e.message));
    } else {
      setSlots([]);
    }
  }, [date, selected.join(',')]);

  const checkSelectedTime = async (candidate: string) => {
    if (!date || !selected.length || !candidate) return true;
    try {
      const result = await api<{ available: boolean }>(`/availability/check?date=${encodeURIComponent(date)}&time=${encodeURIComponent(candidate)}&serviceIds=${encodeURIComponent(selected.join(','))}`);
      if (!result.available) {
        window.alert(overlapWarning);
        return false;
      }
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  const minDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(Date.now() + 2 * 60 * 60 * 1000));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^\+?[0-9 ()-]{8,18}$/.test(phone)) {
      setError('Please enter a valid phone number.');
      return;
    }
    if (!selected.length) {
      setError('Please choose at least one service.');
      return;
    }
    if (!date) {
      setError('Please select an appointment date.');
      return;
    }
    if (!time) {
      setError('Please choose or enter a valid time.');
      return;
    }
    setLoading(true);
    try {
      const b = await api<Booking>('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          customerName: name,
          customerPhone: phone,
          serviceIds: selected,
          date,
          time,
          customTimeRequest: custom
        })
      });
      setDone(b);
    } catch (e) {
      const message = (e as Error).message;
      if (message === overlapWarning) {
        window.alert(message);
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout>
      <div className="inner-page booking-page">
        <Title eyebrow="Reserve your time" title={<>A little time<br /><em>for yourself.</em></>} copy="Choose your service and a time that works for you." />
        <form onSubmit={submit}>
          <div className="booking-step">
            <div className="step-title">
              <span>01</span>
              <div>
                <h2>Your details</h2>
                <p>Just the essentials to hold your appointment.</p>
              </div>
            </div>
            <div className="form-grid">
              <label>
                Full name
                <input required minLength={2} value={name} onChange={e => setName(e.target.value)} placeholder="Your name" />
              </label>
              <label>
                Phone number
                <input required value={phone} onChange={e => setPhone(e.target.value)} placeholder="+91 98765 43210" type="tel" />
              </label>
            </div>
          </div>

          <div className="booking-step">
            <div className="step-title">
              <span>02</span>
              <div>
                <h2>Select service(s)</h2>
                <p>Click to select the service(s) you want.</p>
              </div>
            </div>
            <div className="booking-services">
              {services.map((s, i) => {
                const sid = getServiceId(s);
                const isChosen = selected.includes(sid);
                return (
                  <button
                    type="button"
                    className={`booking-service ${isChosen ? 'chosen' : ''}`}
                    onClick={() => {
                      setSelected(v => v.includes(sid) ? v.filter(x => x !== sid) : [...v, sid]);
                    }}
                    key={sid || i}
                  >
                    <span className="select-check">{isChosen && <Check size={13} />}</span>
                    <img
                      src={resolveServiceImage(s, i)}
                      alt={s.name}
                      onError={e => {
                        (e.target as HTMLImageElement).src = getServiceFallback(s.name, i);
                      }}
                    />
                    <span className="booking-service-text">
                      <strong>{s.name}</strong>
                      <small>{s.durationMinutes} min</small>
                      <b>{money(s.price)}</b>
                    </span>
                  </button>
                );
              })}
            </div>
            {active.length > 0 && (
              <div className="booking-total">
                <span>{active.length} service{active.length > 1 ? 's' : ''} · {duration} min</span>
                <strong>{money(price)}</strong>
              </div>
            )}
          </div>

          <div className="booking-step">
            <div className="step-title">
              <span>03</span>
              <div>
                <h2>Choose a date</h2>
                <p>Click the field to open the calendar.</p>
              </div>
            </div>
            <div className="date-field-container">
              <label className="date-field">
                Appointment date
                <div className="date-input-wrap">
                  <input
                    type="date"
                    min={minDate}
                    value={date}
                    onClick={(e) => {
                      try { (e.currentTarget as any).showPicker?.(); } catch {}
                    }}
                    onChange={e => {
                      setDate(e.target.value);
                      setTime('');
                    }}
                  />
                  <button
                    type="button"
                    className="date-picker-icon-btn"
                    aria-label="Open calendar"
                    onClick={(e) => {
                      const input = e.currentTarget.parentElement?.querySelector('input');
                      try { (input as any)?.showPicker?.(); } catch { input?.focus(); }
                    }}
                  >
                    <i className="bi bi-calendar-event" style={{ fontSize: 18 }}></i>
                  </button>
                </div>
              </label>
            </div>
          </div>

          <div className="booking-step">
            <div className="step-title">
              <span>04</span>
              <div>
                <h2>Choose a time</h2>
                <p>Times reflect your selected service duration.</p>
              </div>
            </div>
            {!date || !selected.length ? (
              <p className="hint">Select services and a date to see available times.</p>
            ) : slots.length ? (
              <div className="time-grid">
                {slots.map(slot => (
                  <button
                    type="button"
                    key={slot}
                    className={`time-chip ${time === slot && !custom ? 'selected' : ''}`}
                    onClick={async () => {
                      setTime(slot);
                      setCustom(false);
                      await checkSelectedTime(slot);
                    }}
                  >
                    {new Date(`2000-01-01T${slot}`).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}
                  </button>
                ))}
                <button
                  type="button"
                  className={`time-chip custom-chip ${custom ? 'selected' : ''}`}
                  onClick={() => {
                    setCustom(true);
                    setTime('');
                  }}
                >
                  Request a time
                </button>
              </div>
            ) : (
              <div className="empty-inline">
                No standard slots available on this date.
                <button type="button" className="text-link" onClick={() => { setCustom(true); setTime('10:00'); }}>
                  Request a preferred time
                </button>
              </div>
            )}
            {custom && (
              <label className="date-field custom-field">
                Preferred time
                <input
                  type="time"
                  required
                  value={time}
                  onClick={(e) => {
                    try { (e.currentTarget as any).showPicker?.(); } catch {}
                  }}
                  onChange={async e => {
                    const candidate = e.target.value;
                    setTime(candidate);
                    await checkSelectedTime(candidate);
                  }}
                />
                <small>This is a custom request, pending salon confirmation.</small>
              </label>
            )}
          </div>

          {error && <div className="form-error" role="alert">{error}</div>}

          <div className="booking-submit">
            <div>
              <span>Estimated total</span>
              <strong>{money(price)}</strong>
            </div>
            <button className="button primary" disabled={loading || !selected.length}>
              {loading ? 'Saving your booking…' : <>Confirm booking <ArrowRight size={18} /></>}
            </button>
          </div>
        </form>
      </div>

      {done && (
        <div className="modal-backdrop">
          <div className="confirm-modal">
            <button className="modal-close" onClick={() => setDone(null)} aria-label="Close"><X /></button>
            <div className="confirm-icon"><Check /></div>
            <Eyebrow>{done.status === 'PENDING' ? 'Request received' : 'Your appointment is set'}</Eyebrow>
            <h2>{done.status === 'PENDING' ? 'Time request sent.' : 'You’re in the chair.'}</h2>
            <p>
              {done.status === 'PENDING'
                ? 'Your preferred time is pending confirmation from the salon.'
                : 'Your booking has been confirmed. Save these details for your visit.'}
            </p>
            <div className="confirm-detail">
              <span>Reference</span><strong>{done.reference}</strong>
              <span>Name</span><strong>{done.customerName}</strong>
              <span>Phone</span><strong>•••• {done.customerPhone.slice(-4)}</strong>
              <span>Services</span><strong>{done.services.map(s => s.serviceNameSnapshot).join(', ')}</strong>
              <span>Date &amp; time</span><strong>{new Date(done.startAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}</strong>
              <span>Estimated total</span><strong>{money(done.totalPrice)}</strong>
              <span>Status</span><strong>{done.status}</strong>
            </div>
            <button className="button primary full" onClick={() => window.print()}>Print / save confirmation</button>
            <p className="screenshot-tip">Keep this reference handy for future updates.</p>

            <div className="print-slip-footer">
              <strong>Fredo All of The — Men’s Salon &amp; Grooming</strong>
              <p>“You drop in, sit, you are in the chair.”</p>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

function AdminLogin({ onLogin }: { onLogin: () => void }) {
  const [username, setUser] = useState('');
  const [password, setPass] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/admin/login', { method: 'POST', body: JSON.stringify({ username, password }) });
      onLogin();
      navigate('/admin/dashboard');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-login">
      <Brand />
      <Eyebrow>Salon management</Eyebrow>
      <h1>Good to see<br /><em>you again.</em></h1>
      <form onSubmit={submit}>
        <label>
          Username
          <input value={username} onChange={e => setUser(e.target.value)} required autoComplete="username" />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={e => setPass(e.target.value)} required autoComplete="current-password" />
        </label>
        {error && <div className="form-error">{error}</div>}
        <button className="button primary full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <Link className="text-link" to="/">← Return to customer site</Link>
    </div>
  );
}

function Admin({ onLogout }: { onLogout: () => void }) {
  const [stats, setStats] = useState<any>({});
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [tab, setTab] = useState('overview');
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Export Data state
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportBookings, setExportBookings] = useState<Booking[]>([]);
  const [exportLoading, setExportLoading] = useState(false);

  // Service modal state for adding and editing prices & services
  const [serviceModal, setServiceModal] = useState<{
    isOpen: boolean;
    isEdit: boolean;
    serviceId?: string;
    name: string;
    description: string;
    price: number | string;
    durationMinutes: number | string;
    category: string;
    imageUrl: string;
  }>({
    isOpen: false,
    isEdit: false,
    name: '',
    description: '',
    price: '',
    durationMinutes: 30,
    category: 'HAIR',
    imageUrl: ''
  });

  const load = () =>
    Promise.all([
      api<any>('/admin/stats'),
      api<any>('/admin/bookings').then(x => x.items),
      api<Service[]>('/admin/services')
    ])
      .then(([a, b, c]) => {
        setStats(a);
        setBookings(b);
        setServices(c);
      })
      .catch(e => {
        setError(e.message);
        if (e.message.includes('sign')) onLogout();
      });

  useEffect(() => {
    load();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setTimeout(() => setRefreshing(false), 600);
    }
  };

  const deleteBooking = async (id: string) => {
    if (!confirm('Remove this appointment from the active appointment list?\n\n(All booking confirmation records remain permanently preserved in the Export Data sheet).')) return;
    try {
      await api(`/admin/bookings/${id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const openExportModal = async () => {
    setExportModalOpen(true);
    setExportLoading(true);
    try {
      const data = await api<{ items: Booking[] }>('/admin/bookings/export');
      setExportBookings(data.items);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setExportLoading(false);
    }
  };

  const downloadCSV = () => {
    if (!exportBookings.length) return;
    const headers = ['Reference', 'Date', 'Time', 'Customer Name', 'Customer Phone', 'Services', 'Total Amount (INR)', 'Status'];
    const rows = exportBookings.map(b => {
      const d = new Date(b.startAt);
      const dateStr = d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
      const timeStr = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
      const servicesStr = b.services.map(s => s.serviceNameSnapshot).join(' + ');
      return [
        b.reference,
        dateStr,
        timeStr,
        `"${b.customerName.replace(/"/g, '""')}"`,
        `"${b.customerPhone}"`,
        `"${servicesStr.replace(/"/g, '""')}"`,
        b.totalPrice,
        b.status
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Fredo_Salon_Bookings_Archive_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const openAddService = () => {
    setServiceModal({
      isOpen: true,
      isEdit: false,
      name: '',
      description: '',
      price: '',
      durationMinutes: 30,
      category: 'HAIR',
      imageUrl: ''
    });
  };

  const openEditService = (s: Service) => {
    setServiceModal({
      isOpen: true,
      isEdit: true,
      serviceId: s.id || (s as any)._id,
      name: s.name,
      description: s.description || '',
      price: s.price,
      durationMinutes: s.durationMinutes,
      category: s.category || 'HAIR',
      imageUrl: s.imageUrl || ''
    });
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const priceNum = Number(serviceModal.price);
    const durNum = Number(serviceModal.durationMinutes);
    if (isNaN(priceNum) || priceNum < 0) {
      alert('Please enter a valid price in rupees.');
      return;
    }
    if (isNaN(durNum) || durNum < 5) {
      alert('Please enter a valid duration (minimum 5 minutes).');
      return;
    }

    try {
      const payload = {
        name: serviceModal.name,
        description: serviceModal.description,
        price: priceNum,
        durationMinutes: durNum,
        category: serviceModal.category,
        imageUrl: serviceModal.imageUrl.trim()
      };
      if (serviceModal.isEdit && serviceModal.serviceId) {
        await api(`/admin/services/${serviceModal.serviceId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
      } else {
        await api('/admin/services', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      }
      setServiceModal(prev => ({ ...prev, isOpen: false }));
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const tabs: { id: string; icon: string; label: string }[] = [
    { id: 'overview', icon: 'bi bi-speedometer2', label: 'Overview' },
    { id: 'bookings', icon: 'bi bi-calendar-check', label: 'Bookings' },
    { id: 'services', icon: 'bi bi-scissors', label: 'Services & pricing' },
    { id: 'announcements', icon: 'bi bi-megaphone', label: 'Announcements' },
    { id: 'gallery', icon: 'bi bi-images', label: 'Gallery manager' },
    { id: 'settings', icon: 'bi bi-gear', label: 'Salon settings' }
  ];

  return (
    <div className="admin-shell">
      {/* Mobile / Tablet Top Navigation Header */}
      <div className="admin-mobile-bar">
        <Brand />
        <div className="admin-mobile-controls">
          <Link className="admin-site-link" to="/">View Site</Link>
          <button
            className="icon-button admin-hamburger-btn"
            aria-label="Toggle admin navigation"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            <i className={`bi ${mobileMenuOpen ? 'bi-x-lg' : 'bi-list'}`} style={{ fontSize: 20 }}></i>
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div
          className="admin-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`admin-side ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="admin-side-header">
          <Brand />
          <button className="icon-button admin-side-close" onClick={() => setMobileMenuOpen(false)} aria-label="Close menu">
            <i className="bi bi-x-lg"></i>
          </button>
        </div>
        <span className="admin-label">WORKSPACE</span>
        <div className="admin-side-tabs">
          {tabs.map(t => (
            <button
              key={t.id}
              className={`admin-nav-item ${tab === t.id ? 'active' : ''}`}
              onClick={() => {
                setTab(t.id);
                setMobileMenuOpen(false);
              }}
            >
              <span className="admin-nav-icon"><i className={t.icon}></i></span>
              <span className="admin-nav-text">{t.label}</span>
            </button>
          ))}
        </div>
        <div className="admin-side-footer">
          <button
            className="logout"
            onClick={async () => {
              await api('/admin/logout', { method: 'POST' });
              onLogout();
            }}
          >
            <i className="bi bi-box-arrow-right"></i>
            <span>Sign out</span>
          </button>
          <Link className="back-site" to="/">← Customer website</Link>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-top">
          <div>
            <Eyebrow>Fredo All of The</Eyebrow>
            <h1>
              {tab === 'overview' ? 'Dashboard' :
               tab === 'bookings' ? 'Appointments' :
               tab === 'services' ? 'Services & pricing' :
               tab === 'announcements' ? 'Announcements' :
               tab === 'gallery' ? 'Gallery manager' :
               'Salon settings'}
            </h1>
          </div>
          <button
            className={`button outline admin-refresh-btn ${refreshing ? 'is-refreshing' : ''}`}
            onClick={handleRefresh}
            disabled={refreshing}
          >
            Refresh <i className={`bi bi-arrow-clockwise refresh-icon ${refreshing ? 'spin-anim' : ''}`}></i>
          </button>
        </header>

        {error && <div className="form-error">{error}</div>}

        {tab === 'overview' && (
          <>
            <div className="stats-grid">
              {[
                ['Today’s bookings', stats.todayBookings ?? '—'],
                ['Total bookings', stats.totalBookings ?? '—'],
                ['Pending', stats.pending ?? '—'],
                ['Confirmed', stats.confirmed ?? '—'],
                ['Active services', stats.activeServices ?? '—'],
                ['Active notices', stats.activeNotifications ?? '—']
              ].map(([a, b]) => (
                <div className="stat-card" key={a}>
                  <span>{a}</span>
                  <strong>{b}</strong>
                </div>
              ))}
            </div>
            <AdminBookings
              bookings={bookings}
              onDelete={deleteBooking}
              onOpenExport={openExportModal}
            />
          </>
        )}

        {tab === 'bookings' && (
          <>
            <label className="search-box">
              Search by customer or phone
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Type name or phone number..." />
            </label>
            <AdminBookings
              bookings={bookings.filter(b =>
                b.customerName.toLowerCase().includes(q.toLowerCase()) || b.customerPhone.includes(q)
              )}
              onDelete={deleteBooking}
              onOpenExport={openExportModal}
            />
          </>
        )}

        {tab === 'services' && (
          <div className="admin-panel">
            <div className="panel-heading">
              <h2>Service catalogue</h2>
              <button className="button primary" onClick={openAddService}>
                <i className="bi bi-plus-lg"></i> Add service
              </button>
            </div>
            <div className="admin-services-list">
              {services.map(s => {
                const serviceId = s.id || (s as any)._id;
                return (
                  <div className="admin-service-row" key={serviceId}>
                    <img
                      src={resolveServiceImage(s)}
                      alt={s.name}
                      style={{ width: 44, height: 44, borderRadius: 6, objectFit: 'cover', border: '1px solid #3c3427', flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong>{s.name}</strong>
                      <small>{s.durationMinutes} min · {s.active ? 'Active' : 'Hidden'} · {s.category}</small>
                    </div>
                    <b>{money(s.price)}</b>
                    <div className="admin-row-actions">
                      <button onClick={() => openEditService(s)}>
                        <i className="bi bi-pencil-square"></i> Edit
                      </button>
                      <button
                        onClick={async () => {
                          try {
                            await api(`/admin/services/${serviceId}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ active: !s.active })
                            });
                            load();
                          } catch (e) {
                            setError((e as Error).message);
                          }
                        }}
                      >
                        {s.active ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'announcements' && <Announcements onError={setError} />}
        {tab === 'gallery' && <GalleryAdmin onError={setError} />}
        {tab === 'settings' && <SettingsAdmin onError={setError} />}
      </main>

      {/* Edit / Add Service Modal */}
      {serviceModal.isOpen && (
        <div className="modal-backdrop">
          <div className="admin-service-modal">
            <div className="modal-header">
              <h3>{serviceModal.isEdit ? 'Edit Service & Price' : 'Add New Service'}</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setServiceModal(prev => ({ ...prev, isOpen: false }))}
                aria-label="Close"
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>
            <form onSubmit={handleSaveService}>
              <label>
                Service Name
                <input
                  required
                  value={serviceModal.name}
                  onChange={e => setServiceModal({ ...serviceModal, name: e.target.value })}
                  placeholder="e.g. Haircut & Styling"
                />
              </label>
              <div className="form-row-2">
                <label>
                  Price (₹)
                  <input
                    type="number"
                    required
                    min="0"
                    value={serviceModal.price}
                    onChange={e => setServiceModal({ ...serviceModal, price: e.target.value })}
                    placeholder="e.g. 399"
                  />
                </label>
                <label>
                  Duration (Minutes)
                  <input
                    type="number"
                    required
                    min="5"
                    step="5"
                    value={serviceModal.durationMinutes}
                    onChange={e => setServiceModal({ ...serviceModal, durationMinutes: e.target.value })}
                    placeholder="e.g. 45"
                  />
                </label>
              </div>
              <label>
                Category
                <select
                  value={serviceModal.category}
                  onChange={e => setServiceModal({ ...serviceModal, category: e.target.value })}
                >
                  <option value="HAIR">Hair</option>
                  <option value="BEARD">Beard</option>
                  <option value="SKINCARE">Skincare</option>
                  <option value="COLOR">Color</option>
                  <option value="COMBO">Combo</option>
                </select>
              </label>
              <label>
                Description (Optional)
                <textarea
                  value={serviceModal.description}
                  onChange={e => setServiceModal({ ...serviceModal, description: e.target.value })}
                  placeholder="Short details about this service..."
                  rows={2}
                />
              </label>
              <label>
                Cover Photo URL (Optional)
                <input
                  value={serviceModal.imageUrl}
                  onChange={e => setServiceModal({ ...serviceModal, imageUrl: e.target.value })}
                  placeholder="https://... (or leave blank to use luxury salon photo)"
                />
              </label>
              <div className="modal-actions">
                <button
                  type="button"
                  className="button outline"
                  onClick={() => setServiceModal(prev => ({ ...prev, isOpen: false }))}
                >
                  Cancel
                </button>
                <button type="submit" className="button primary">
                  {serviceModal.isEdit ? 'Save Changes' : 'Add Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Export Data Modal */}
      {exportModalOpen && (
        <div className="modal-backdrop">
          <div className="admin-export-modal">
            <div className="modal-header">
              <div>
                <h3>Permanent Booking Archive</h3>
                <p className="modal-subtext">
                  All confirmation records are saved permanently date-wise ({exportBookings.length} total records).
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setExportModalOpen(false)}
                aria-label="Close"
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>
            <div className="export-actions-bar">
              <button className="button primary" onClick={downloadCSV} disabled={!exportBookings.length}>
                <i className="bi bi-file-earmark-arrow-down"></i> Download CSV / Excel Sheet
              </button>
              <button className="button outline" onClick={openExportModal}>
                <i className="bi bi-arrow-clockwise"></i> Refresh Records
              </button>
            </div>
            {exportLoading ? (
              <div className="export-loading">Loading all historical booking records…</div>
            ) : exportBookings.length ? (
              <div className="export-table-wrap">
                <table className="export-table">
                  <thead>
                    <tr>
                      <th>Date &amp; Time</th>
                      <th>Reference</th>
                      <th>Customer</th>
                      <th>Phone</th>
                      <th>Services</th>
                      <th>Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exportBookings.map(b => (
                      <tr key={b.id || (b as any)._id}>
                        <td>
                          <strong>{new Date(b.startAt).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })}</strong>
                          <small>{new Date(b.startAt).toLocaleTimeString('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' })}</small>
                        </td>
                        <td><code>{b.reference}</code></td>
                        <td>{b.customerName}</td>
                        <td>{b.customerPhone}</td>
                        <td>{b.services.map(s => s.serviceNameSnapshot).join(', ')}</td>
                        <td>{money(b.totalPrice)}</td>
                        <td><span className="status confirmed">{b.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-inline">No booking records found in archive.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AdminBookings({
  bookings,
  onDelete,
  onOpenExport
}: {
  bookings: Booking[];
  onDelete: (id: string) => void;
  onOpenExport: () => void;
}) {
  return (
    <div className="admin-panel">
      <div className="panel-heading appointments-heading">
        <div>
          <h2>Appointments</h2>
          <span className="appointments-sub">{bookings.length} active (auto-resets monthly)</span>
        </div>
        <button className="button outline export-data-btn" onClick={onOpenExport}>
          <i className="bi bi-file-earmark-spreadsheet"></i> Export Data
        </button>
      </div>
      {bookings.length ? (
        <div className="booking-table-wrap">
          <table className="booking-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Service</th>
                <th>Date &amp; time</th>
                <th>Total</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map(b => {
                const bookingId = b.id || (b as any)._id;
                return (
                  <tr key={bookingId}>
                    <td>
                      <strong>{b.customerName}</strong>
                      <small>{b.customerPhone}</small>
                    </td>
                    <td>{b.services.map(s => s.serviceNameSnapshot).join(', ')}</td>
                    <td>
                      {new Date(b.startAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}
                      {b.customTimeRequest && <small className="tag-pill">Custom request</small>}
                    </td>
                    <td>{money(b.totalPrice)}</td>
                    <td>
                      {/* Only single status CONFIRMED displayed */}
                      <span className="status confirmed">CONFIRMED</span>
                    </td>
                    <td>
                      <button
                        className="delete-row-btn"
                        onClick={() => onDelete(bookingId)}
                        title="Remove this appointment from list"
                      >
                        <i className="bi bi-trash3"></i> Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-inline">No active bookings in the current month.</div>
      )}
    </div>
  );
}

function Announcements({ onError }: { onError: (e: string) => void }) {
  const [items, setItems] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [publishAt, setPublishAt] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');

  const load = () => api<any[]>('/admin/announcements').then(setItems).catch(e => onError(e.message));
  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api('/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title,
          message,
          ...(publishAt ? { publishAt: new Date(publishAt).toISOString() } : {}),
          ...(startAt ? { startAt: new Date(startAt).toISOString() } : {}),
          ...(endAt ? { endAt: new Date(endAt).toISOString() } : {})
        })
      });
      setTitle('');
      setMessage('');
      setPublishAt('');
      setStartAt('');
      setEndAt('');
      load();
    } catch (e) {
      onError((e as Error).message);
    }
  }

  return (
    <div className="admin-panel">
      <h2>Create an announcement</h2>
      <form className="admin-form" onSubmit={create}>
        <label>Title<input required value={title} onChange={e => setTitle(e.target.value)} /></label>
        <label>Message<textarea required value={message} onChange={e => setMessage(e.target.value)} /></label>
        <label>Publish at (optional)<input type="datetime-local" value={publishAt} onChange={e => setPublishAt(e.target.value)} /></label>
        <label>Visible from (optional)<input type="datetime-local" value={startAt} onChange={e => setStartAt(e.target.value)} /></label>
        <label>Visible until (optional)<input type="datetime-local" value={endAt} onChange={e => setEndAt(e.target.value)} /></label>
        <button className="button primary">{publishAt ? 'Schedule announcement' : 'Publish now'}</button>
      </form>
      <h2>Announcements</h2>
      <div className="admin-notices-list">
        {items.map(n => (
          <div className="notice-admin" key={n.id || n._id}>
            <div>
              <strong>{n.title}</strong>
              <p>{n.message}</p>
              <small>{new Date(n.publishAt).toLocaleString()} · {n.active ? 'Active' : 'Inactive'}</small>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                onClick={async () => {
                  await api(`/admin/announcements/${n.id || n._id}`, { method: 'PATCH', body: JSON.stringify({ active: !n.active }) });
                  load();
                }}
              >
                {n.active ? 'Deactivate' : 'Activate'}
              </button>
              <button
                type="button"
                style={{ borderColor: 'rgba(235, 87, 87, 0.4)', color: '#ff6b6b' }}
                onClick={async () => {
                  if (!confirm(`Are you sure you want to delete "${n.title}"?`)) return;
                  try {
                    await api(`/admin/announcements/${n.id || n._id}`, { method: 'DELETE' });
                    load();
                  } catch (e) {
                    onError((e as Error).message);
                  }
                }}
                title="Delete announcement"
              >
                <i className="bi bi-trash" /> Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GalleryAdmin({ onError }: { onError: (e: string) => void }) {
  const [category, setCategory] = useState('HAIRCUT');
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [items, setItems] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);

  const load = () => api<any[]>('/admin/gallery').then(setItems).catch(e => onError(e.message));
  useEffect(() => { load(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    const form = new FormData();
    form.append('image', file);
    form.append('category', category);
    form.append('caption', caption);
    try {
      await api('/admin/gallery', { method: 'POST', body: form });
      setFile(null);
      setCaption('');
      load();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function edit(item: any) {
    const id = item.id || item._id;
    const nextCaption = prompt('Photo caption', item.caption || '');
    if (nextCaption === null) return;
    const nextCategory = prompt('Category: HAIRCUT, BEARD_STYLING, FACIAL, HAIR_SPA, HAIR_COLOR, OTHER', item.category);
    if (!nextCategory) return;
    const displayOrder = Number(prompt('Display order', String(item.displayOrder || 0)));
    try {
      await api(`/admin/gallery/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ caption: nextCaption, category: nextCategory, displayOrder })
      });
      load();
    } catch (e) {
      onError((e as Error).message);
    }
  }

  return (
    <div className="admin-panel">
      <h2>Add a gallery photo</h2>
      <form className="admin-form" onSubmit={submit}>
        <label>
          Photo (JPG, PNG, WebP &le; 5MB)
          <input required type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setFile(e.target.files?.[0] || null)} />
        </label>
        <label>
          Category
          <select value={category} onChange={e => setCategory(e.target.value)}>
            {['HAIRCUT', 'BEARD_STYLING', 'FACIAL', 'HAIR_SPA', 'HAIR_COLOR', 'OTHER'].map(c => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>Caption<input value={caption} onChange={e => setCaption(e.target.value)} placeholder="Short style description..." /></label>
        <button className="button primary" disabled={uploading}>
          {uploading ? 'Uploading image…' : 'Upload photo'}
        </button>
      </form>
      <h2>Gallery photos ({items.length})</h2>
      <div className="admin-gallery">
        {items.map(i => (
          <div key={i.id || i._id} className="admin-gallery-item">
            <img src={i.imageUrl} alt={i.caption || i.category} />
            <div className="admin-gallery-info">
              <span>{i.caption || i.category}</span>
              <div className="admin-gallery-buttons">
                <button onClick={() => edit(i)}>Edit</button>
                <button
                  className="danger-btn"
                  onClick={async () => {
                    if (confirm('Remove this photo from the gallery?')) {
                      await api(`/admin/gallery/${i.id || i._id}`, { method: 'DELETE' });
                      load();
                    }
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function OwnerPhotoCropper({ currentUrl, onSaved, onError }: { currentUrl: string; onSaved: (url: string) => void; onError: (e: string) => void }) {
  const [src, setSrc] = useState('');
  const [scale, setScale] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const rawFile = useRef<File | null>(null);

  // Exact profile section frame aspect: 260px width x 290px height
  const FRAME_W = 260;
  const FRAME_H = 290;
  const PADDING = 7; // Inner padding matching .owner-image
  const INNER_W = FRAME_W - PADDING * 2; // 246
  const INNER_H = FRAME_H - PADDING * 2; // 276

  function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    rawFile.current = f;
    const reader = new FileReader();
    reader.onload = ev => {
      setSrc(ev.target?.result as string);
      setScale(1);
      setOffsetX(0);
      setOffsetY(0);
    };
    reader.readAsDataURL(f);
  }

  function onMouseDown(e: React.MouseEvent) {
    e.preventDefault();
    setDragging(true);
    setDragStart({ x: e.clientX - offsetX, y: e.clientY - offsetY });
  }
  function onMouseMove(e: React.MouseEvent) {
    if (!dragging) return;
    setOffsetX(e.clientX - dragStart.x);
    setOffsetY(e.clientY - dragStart.y);
  }
  function onMouseUp() {
    setDragging(false);
  }
  function onTouchStart(e: React.TouchEvent) {
    const t = e.touches[0];
    setDragging(true);
    setDragStart({ x: t.clientX - offsetX, y: t.clientY - offsetY });
  }
  function onTouchMove(e: React.TouchEvent) {
    if (!dragging) return;
    const t = e.touches[0];
    setOffsetX(t.clientX - dragStart.x);
    setOffsetY(t.clientY - dragStart.y);
  }

  async function save() {
    if (!rawFile.current) return;
    setSaving(true);
    try {
      const img = new Image();
      img.src = src;
      await new Promise(r => { img.onload = r; });

      // We export at high-res (e.g. 2.5x of the container dimensions)
      const exportMultiplier = 2.5;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(INNER_W * exportMultiplier);
      canvas.height = Math.round(INNER_H * exportMultiplier);
      const ctx = canvas.getContext('2d')!;

      // In the preview:
      // The displayed image dimensions inside the INNER_W x INNER_H container are:
      // displayW = INNER_W * scale
      // displayH = INNER_H * scale
      // (because CSS width: scale*100%, height: scale*100%, objectFit: cover)
      //
      // And the image is centered then offset:
      // displayX = (INNER_W - displayW) / 2 + offsetX
      // displayY = (INNER_H - displayH) / 2 + offsetY
      //
      // For object-fit: cover on an element of size (displayW x displayH):
      const displayW = INNER_W * scale;
      const displayH = INNER_H * scale;

      const imgAspect = img.naturalWidth / img.naturalHeight;
      const elemAspect = displayW / displayH; // which equals INNER_W / INNER_H

      let renderW = displayW;
      let renderH = displayH;
      let renderX = (INNER_W - displayW) / 2 + offsetX;
      let renderY = (INNER_H - displayH) / 2 + offsetY;

      if (imgAspect > elemAspect) {
        // Image is wider than container element: object-fit cover scales by height
        renderH = displayH;
        renderW = displayH * imgAspect;
        renderX = (INNER_W - displayW) / 2 + offsetX + (displayW - renderW) / 2;
      } else {
        // Image is taller than container element: object-fit cover scales by width
        renderW = displayW;
        renderH = displayW / imgAspect;
        renderY = (INNER_H - displayH) / 2 + offsetY + (displayH - renderH) / 2;
      }

      // Draw onto export canvas using exact pixel mapping
      ctx.drawImage(
        img,
        renderX * exportMultiplier,
        renderY * exportMultiplier,
        renderW * exportMultiplier,
        renderH * exportMultiplier
      );

      const blob: Blob = await new Promise(r => canvas.toBlob(b => r(b!), 'image/jpeg', 0.92));
      const form = new FormData();
      form.append('image', blob, 'owner.jpg');
      const res = await fetch('/api/admin/owner-image', { method: 'POST', body: form, credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onSaved(data.imageUrl);
      setSrc('');
      rawFile.current = null;
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ gridColumn: '1/-1', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label style={{ fontWeight: 600, fontSize: 11, color: '#d8aa59', letterSpacing: '0.1em', marginBottom: 2 }}>
        OWNER / PROFILE PHOTO
      </label>
      <p style={{ margin: 0, fontSize: 12, color: '#aaa69e', maxWidth: 640, lineHeight: 1.5 }}>
        Customize your portrait inside the actual profile arch frame. Drag the image to reposition it, and use the zoom slider to resize it until it fits nicely.
      </p>

      {/* Frame preview and controls container */}
      <div style={{ display: 'flex', gap: 28, alignItems: 'flex-start', flexWrap: 'wrap', marginTop: 6 }}>
        {/* Actual Arch Frame Preview matching .owner-image */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: FRAME_W,
              height: FRAME_H,
              borderRadius: '48% 48% 6px 6px',
              border: '1px solid #d8aa59',
              padding: PADDING,
              background: '#090909',
              boxShadow: '0 8px 30px rgba(0,0,0,0.6)',
              flexShrink: 0,
              boxSizing: 'border-box'
            }}
          >
            {/* Inner clipping container matching .owner-image img */}
            <div
              style={{
                width: '100%',
                height: '100%',
                borderRadius: 'inherit',
                overflow: 'hidden',
                position: 'relative',
                background: '#151412',
                cursor: src ? (dragging ? 'grabbing' : 'grab') : 'default',
                userSelect: 'none'
              }}
              onMouseDown={src ? onMouseDown : undefined}
              onMouseMove={src ? onMouseMove : undefined}
              onMouseUp={onMouseUp}
              onMouseLeave={onMouseUp}
              onTouchStart={src ? onTouchStart : undefined}
              onTouchMove={src ? onTouchMove : undefined}
              onTouchEnd={onMouseUp}
            >
              {src ? (
                <img
                  src={src}
                  draggable={false}
                  alt="Cropping preview"
                  style={{
                    position: 'absolute',
                    width: `${scale * 100}%`,
                    height: `${scale * 100}%`,
                    objectFit: 'cover',
                    left: `calc(50% - ${scale * 50}% + ${offsetX}px)`,
                    top: `calc(50% - ${scale * 50}% + ${offsetY}px)`,
                    pointerEvents: 'none',
                    filter: 'saturate(0.7)'
                  }}
                />
              ) : currentUrl ? (
                <img
                  src={currentUrl}
                  alt="Current owner"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'saturate(0.7)' }}
                />
              ) : (
                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#5a4e38', flexDirection: 'column', gap: 8 }}>
                  <i className="bi bi-person" style={{ fontSize: 44, color: '#d8aa59', opacity: 0.7 }} />
                  <span style={{ fontSize: 11, color: '#7e786d' }}>No photo uploaded</span>
                </div>
              )}

              {/* Helpful overlay hint while dragging */}
              {src && dragging && (
                <div style={{ position: 'absolute', inset: 0, border: '1px dashed #d8aa59', pointerEvents: 'none', borderRadius: 'inherit' }} />
              )}
            </div>
          </div>

          <span style={{ fontSize: 11, color: '#7e786d', textAlign: 'center' }}>
            {src ? 'Drag photo to position · Adjust zoom below' : 'Live preview in actual frame'}
          </span>
        </div>

        {/* Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1, minWidth: 220, maxWidth: 360, paddingTop: 4 }}>
          <button
            type="button"
            className="button outline"
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            onClick={() => fileRef.current?.click()}
          >
            <i className="bi bi-upload" /> {src ? 'Choose different photo' : 'Upload photo'}
          </button>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={pickFile} />

          {src && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, background: '#12110f', padding: 14, borderRadius: 6, border: '1px solid #26221c' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: '#d8aa59' }}>Zoom &amp; Size</span>
                  <span style={{ fontSize: 11, color: '#a69f91' }}>{Math.round(scale * 100)}%</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <i className="bi bi-zoom-out" style={{ fontSize: 13, color: '#a69f91' }} />
                  <input
                    type="range"
                    min={0.4}
                    max={3.5}
                    step={0.02}
                    value={scale}
                    onChange={e => setScale(Number(e.target.value))}
                    style={{ flex: 1, accentColor: '#d8aa59', cursor: 'pointer' }}
                  />
                  <i className="bi bi-zoom-in" style={{ fontSize: 13, color: '#a69f91' }} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
                <button
                  type="button"
                  className="button outline"
                  style={{ fontSize: 10, padding: '4px 8px', minHeight: 28 }}
                  onClick={() => { setScale(1); setOffsetX(0); setOffsetY(0); }}
                >
                  <i className="bi bi-arrow-counterclockwise" /> Reset position
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8, paddingTop: 6, borderTop: '1px solid #231f19' }}>
                <button
                  type="button"
                  className="button outline"
                  style={{ flex: 1, minHeight: 38, fontSize: 12 }}
                  onClick={() => { setSrc(''); rawFile.current = null; setScale(1); setOffsetX(0); setOffsetY(0); }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button primary"
                  style={{ flex: 1.4, minHeight: 38, fontSize: 12 }}
                  onClick={save}
                  disabled={saving}
                >
                  {saving ? 'Saving…' : <><i className="bi bi-check-lg" /> Save photo</>}
                </button>
              </div>
            </div>
          )}

          {!src && currentUrl && (
            <div style={{ fontSize: 11, color: '#8b8375', lineHeight: 1.4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <i className="bi bi-check2-circle" style={{ color: '#d8aa59', fontSize: 14 }} />
              Current photo is active. Select a new photo above to replace and customize it.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingsAdmin({ onError }: { onError: (e: string) => void }) {
  const [s, setS] = useState<any>({});
  const [hours, setHours] = useState('{}');
  const [holidays, setHolidays] = useState('');

  useEffect(() => {
    api<any>('/settings')
      .then(x => {
        setS(x);
        setHours(JSON.stringify(x.openingHours || {}, null, 2));
        setHolidays((x.holidays || []).join(', '));
      })
      .catch(e => onError(e.message));
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ...s,
          openingHours: JSON.parse(hours),
          holidays: holidays.split(',').map(x => x.trim()).filter(Boolean)
        })
      });
      alert('Salon settings saved.');
    } catch (e) {
      onError((e as Error).message);
    }
  }

  return (
    <div className="admin-panel">
      <h2>Salon details</h2>
      <form className="admin-form settings-form" onSubmit={save}>
        {[
          ['salonName', 'Salon name'],
          ['ownerName', 'Owner name'],
          ['ownerBio', 'Owner introduction'],
          ['address', 'Address'],
          ['contactPhone', 'Phone number'],
          ['mapUrl', 'Map link (for Get Directions button)'],
          ['instagramUrl', 'Instagram URL'],
          ['facebookUrl', 'Facebook URL'],
          ['whatsappUrl', 'WhatsApp URL']
        ].map(([k, label]) => (
          <label key={k}>{label}<input value={s[k] || ''} onChange={e => setS({ ...s, [k]: e.target.value })} /></label>
        ))}
        <label style={{ gridColumn: '1/-1' }}>
          Map Embed URL <span style={{ color: '#a69f91', fontWeight: 400, fontSize: 10 }}>(from Google Maps → Share → Embed a map → copy the src="..." link)</span>
          <input
            value={s.mapEmbedUrl || ''}
            onChange={e => setS({ ...s, mapEmbedUrl: e.target.value })}
            placeholder="https://www.google.com/maps/embed?pb=..."
          />
        </label>
        <label>Opening hours by weekday (JSON)<textarea rows={6} value={hours} onChange={e => setHours(e.target.value)} /></label>
        <label>Holiday dates (comma separated, YYYY-MM-DD)<input value={holidays} onChange={e => setHolidays(e.target.value)} /></label>
        <label>Weekly closed day<input value={s.closedDay || ''} onChange={e => setS({ ...s, closedDay: e.target.value })} /></label>
        <label>Slot interval in minutes<input type="number" min="15" max="180" value={s.slotIntervalMinutes || 30} onChange={e => setS({ ...s, slotIntervalMinutes: Number(e.target.value) })} /></label>
        <label>Booking capacity<input type="number" min="1" max="10" value={s.capacity || 1} onChange={e => setS({ ...s, capacity: Number(e.target.value) })} /></label>
        <label>Booking lead time (minutes)<input type="number" min="0" value={s.leadTimeMinutes || 0} onChange={e => setS({ ...s, leadTimeMinutes: Number(e.target.value) })} /></label>
        <button className="button primary">Save settings</button>
      </form>
      <h2 style={{ marginTop: 28 }}>Profile photo</h2>
      <OwnerPhotoCropper
        currentUrl={s.ownerImageUrl || ''}
        onSaved={url => setS((prev: any) => ({ ...prev, ownerImageUrl: url }))}
        onError={onError}
      />
      <h2>Change admin password</h2>
      <PasswordChange onError={onError} />
    </div>
  );
}

function PasswordChange({ onError }: { onError: (s: string) => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmNext, setConfirmNext] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (next.length < 4) {
      onError('Enter a new password of at least 4 characters.');
      return;
    }
    if (next !== confirmNext) {
      onError('The new password fields do not match.');
      return;
    }
    try {
      await api('/admin/password', { method: 'POST', body: JSON.stringify({ currentPassword: current, newPassword: next }) });
      alert('Password changed. Please sign in again.');
      await api('/admin/logout', { method: 'POST' });
      location.reload();
    } catch (e) {
      onError((e as Error).message);
    }
  }

  const eyeBtn: React.CSSProperties = {
    position: 'absolute',
    right: 12,
    top: '50%',
    transform: 'translateY(-50%)',
    background: 'none',
    border: 'none',
    color: '#a69f91',
    cursor: 'pointer',
    padding: '4px 6px',
    fontSize: 16,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: 1,
    zIndex: 2,
    transition: 'color 0.15s ease'
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    paddingRight: 40
  };

  return (
    <form className="admin-form" onSubmit={submit}>
      <label>Current password
        <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
          <input
            required
            type={showCurrent ? 'text' : 'password'}
            autoComplete="current-password"
            value={current}
            onChange={e => setCurrent(e.target.value)}
            style={inputStyle}
          />
          <button
            type="button"
            style={eyeBtn}
            onClick={() => setShowCurrent(v => !v)}
            aria-label="Toggle password visibility"
            onMouseEnter={e => (e.currentTarget.style.color = '#d8aa59')}
            onMouseLeave={e => (e.currentTarget.style.color = '#a69f91')}
          >
            <i className={`bi ${showCurrent ? 'bi-eye-slash' : 'bi-eye'}`} />
          </button>
        </div>
      </label>
      <label>New password
        <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
          <input
            required
            type={showNext ? 'text' : 'password'}
            autoComplete="new-password"
            value={next}
            onChange={e => setNext(e.target.value)}
            style={inputStyle}
          />
          <button
            type="button"
            style={eyeBtn}
            onClick={() => setShowNext(v => !v)}
            aria-label="Toggle password visibility"
            onMouseEnter={e => (e.currentTarget.style.color = '#d8aa59')}
            onMouseLeave={e => (e.currentTarget.style.color = '#a69f91')}
          >
            <i className={`bi ${showNext ? 'bi-eye-slash' : 'bi-eye'}`} />
          </button>
        </div>
      </label>
      <label>Confirm new password
        <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
          <input
            required
            type={showConfirm ? 'text' : 'password'}
            autoComplete="new-password"
            value={confirmNext}
            onChange={e => setConfirmNext(e.target.value)}
            style={inputStyle}
          />
          <button
            type="button"
            style={eyeBtn}
            onClick={() => setShowConfirm(v => !v)}
            aria-label="Toggle password visibility"
            onMouseEnter={e => (e.currentTarget.style.color = '#d8aa59')}
            onMouseLeave={e => (e.currentTarget.style.color = '#a69f91')}
          >
            <i className={`bi ${showConfirm ? 'bi-eye-slash' : 'bi-eye'}`} />
          </button>
        </div>
      </label>
      <button className="button outline">Change password</button>
    </form>
  );
}

function AdminGate() {
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    api('/admin/me')
      .then(() => setAuthenticated(true))
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  if (checking) return <div className="loading-screen">Loading workspace…</div>;
  return authenticated ? <Admin onLogout={() => setAuthenticated(false)} /> : <AdminLogin onLogin={() => setAuthenticated(true)} />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/services" element={<Services />} />
      <Route path="/gallery" element={<Gallery />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/booking" element={<Booking />} />
      <Route path="/admin/*" element={<AdminGate />} />
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
