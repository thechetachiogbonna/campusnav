import Link from "next/link";

const routePoints = [
  { className: "landing-map-point landing-map-point--library", label: "Library" },
  { className: "landing-map-point landing-map-point--faculty", label: "Faculty" },
  { className: "landing-map-point landing-map-point--you", label: "You are here" },
];

export default function CampusLanding() {
  return (
    <main className="landing-page">
      <header className="landing-header">
        <Link className="landing-brand" href="/" aria-label="CampusNav home">
          <span className="landing-brand-mark" aria-hidden="true">C</span>
          <span>Campus<span>Nav</span></span>
        </Link>
        <nav className="landing-nav" aria-label="Main">
          <a href="#how-it-works">How it works</a>
          <a href="#offline">Offline access</a>
        </nav>
        <div className="landing-header-actions">
          <Link className="landing-login-link" href="/login">Log in</Link>
          <Link className="landing-header-cta" href="/register">Create account</Link>
        </div>
      </header>

      <section className="landing-hero">
        <div className="landing-copy">
          <div className="landing-eyebrow">
            <span className="landing-eyebrow-dot" />
            MADE FOR ESUT
          </div>
          <h1>
            Campus feels
            <span>closer when</span>
            <em>you know the way.</em>
          </h1>
          <p>
            Find lecture halls, faculties, and the places in between. Get
            straightforward directions around Enugu State University.
          </p>
          <div className="landing-hero-actions">
            <Link className="landing-primary-cta" href="/explore">
              Explore the campus <span aria-hidden="true">↗</span>
            </Link>
            <Link className="landing-secondary-cta" href="/register">
              Create a free account
            </Link>
          </div>
          <div className="landing-visitor-note">
            No account needed. <Link href="/explore">Continue as a visitor</Link>
          </div>
          <div className="landing-trust-row">
            <span className="landing-trust-icon" aria-hidden="true">⌖</span>
            <span>Campus places at a glance</span>
            <i />
            <span>Built for getting there</span>
          </div>
        </div>

        <div className="landing-visual" aria-label="Illustrated campus navigation map">
          <div className="landing-map-card">
            <div className="landing-map-topline">
              <span className="landing-map-location">
                <span aria-hidden="true">⌖</span> ESUT Campus
              </span>
              <span className="landing-live-pill"><i /> Explore</span>
            </div>
            <div className="landing-map-art">
              <svg
                className="landing-map-lines"
                viewBox="0 0 640 490"
                fill="none"
                aria-hidden="true"
              >
                <path d="M-20 142C95 148 110 221 221 214c104-6 132-99 253-88 84 8 103 52 190 44" />
                <path d="M40 510c32-111 98-147 185-142 111 6 118 79 208 67 90-12 104-89 229-75" />
                <path d="M132-20c-4 90 55 130 45 212-10 85-65 121-51 219 9 60 41 93 39 114" />
                <path d="M427-10c-46 93-13 142 30 193 42 50 36 103 6 151-29 46-37 98-17 172" />
                <path className="landing-route-line" d="M121 367c54-51 81-70 137-64 56 6 67-77 121-90 52-13 86 37 129 1" />
                <path className="landing-path-dash" d="M121 367c54-51 81-70 137-64 56 6 67-77 121-90 52-13 86 37 129 1" />
              </svg>
              <div className="landing-map-green landing-map-green--one" />
              <div className="landing-map-green landing-map-green--two" />
              <div className="landing-map-building landing-map-building--one" />
              <div className="landing-map-building landing-map-building--two" />
              <div className="landing-map-building landing-map-building--three" />
              <div className="landing-map-building landing-map-building--four" />
              {routePoints.map((point) => (
                <span className={point.className} key={point.label} title={point.label}>
                  {point.className.endsWith("--you") ? "●" : "◆"}
                </span>
              ))}
              <span className="landing-map-label landing-map-label--one">Main Library</span>
              <span className="landing-map-label landing-map-label--two">Faculty of Engineering</span>
              <span className="landing-map-compass" aria-hidden="true">N<br />↑</span>
            </div>
            <div className="landing-route-card">
              <span className="landing-route-icon" aria-hidden="true">↗</span>
              <span><strong>Find your next stop</strong><small>Clear places. Simple directions.</small></span>
              <span className="landing-route-arrow" aria-hidden="true">→</span>
            </div>
          </div>
          <span className="landing-orbit landing-orbit--one" />
          <span className="landing-orbit landing-orbit--two" />
          <span className="landing-visual-caption"><i /> Your campus, a little easier.</span>
        </div>
      </section>

      <section className="landing-features" id="how-it-works">
        <div className="landing-section-heading">
          <span>YOUR CAMPUS, IN REACH</span>
          <h2>Less wandering. More getting there.</h2>
        </div>
        <div className="landing-feature-grid">
          <article className="landing-feature-card">
            <span className="landing-feature-symbol">⌕</span>
            <h3>Find a place</h3>
            <p>Search campus destinations and see where they are before you set off.</p>
          </article>
          <article className="landing-feature-card">
            <span className="landing-feature-symbol">↗</span>
            <h3>Plan your way</h3>
            <p>Choose a destination and get walking or driving directions.</p>
          </article>
          <article className="landing-feature-card" id="offline">
            <span className="landing-feature-symbol">◌</span>
            <h3>Keep places close</h3>
            <p>Save campus places on your device and find them again when offline.</p>
          </article>
        </div>
      </section>

      <footer className="landing-footer">
        <Link className="landing-brand" href="/">
          <span className="landing-brand-mark" aria-hidden="true">C</span>
          <span>Campus<span>Nav</span></span>
        </Link>
        <p>Find your way around ESUT.</p>
        <Link href="/explore">Open the campus map <span aria-hidden="true">→</span></Link>
      </footer>
    </main>
  );
}
