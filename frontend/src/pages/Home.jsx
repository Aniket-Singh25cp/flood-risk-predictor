/**
 * Home.jsx — Minimalistic landing page with background cover, title, subtitle, and 2 CTA buttons.
 */

import { Link } from 'react-router-dom';

export default function Home() {
  return (
    <main
      aria-label="Flood Risk Predictor home"
      style={{
        position: 'relative',
        flex: 1,
        minHeight: 'calc(100vh - var(--navbar-height))',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        textAlign: 'center',
        padding: 'var(--space-8) var(--space-5)',
        backgroundImage: "linear-gradient(rgba(15, 27, 58, 0.68), rgba(15, 27, 58, 0.76)), url('/hero-bg.jpg')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        color: '#ffffff',
      }}
    >
      <div style={{ maxWidth: 640 }}>
        <h1 style={{
          fontSize: 'clamp(2rem, 4.5vw, 3rem)',
          fontWeight: 700,
          lineHeight: 1.15,
          letterSpacing: '-0.02em',
          color: '#ffffff',
          marginBottom: 'var(--space-3)',
        }}>
          Flood Risk Predictor
        </h1>

        <p style={{
          fontSize: 'clamp(0.95rem, 1.8vw, 1.125rem)',
          color: 'rgba(241, 245, 249, 0.88)',
          lineHeight: 1.6,
          marginBottom: 'var(--space-6)',
        }}>
          District-level flood scenario monitoring and heuristic risk estimation across India.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Link
            to="/risk-map"
            className="btn btn-primary btn-lg"
            style={{ background: '#233b8b', borderColor: '#3b5bdb', minWidth: 160 }}
          >
            Risk Map
          </Link>
          <Link
            to="/predict"
            className="btn btn-secondary btn-lg"
            style={{ background: 'rgba(255, 255, 255, 0.96)', color: '#141c24', borderColor: 'transparent', minWidth: 160 }}
          >
            Predict
          </Link>
        </div>
      </div>

      <p style={{
        position: 'absolute',
        bottom: 18,
        left: 16,
        right: 16,
        fontSize: '0.75rem',
        color: 'rgba(226, 232, 240, 0.78)',
      }}>
        Decision-support estimate. Not an official flood warning.
      </p>
    </main>
  );
}
