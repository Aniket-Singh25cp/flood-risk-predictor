/**
 * Navbar.jsx
 * Top hydrological GIS navigation bar with live API health indicator.
 */

import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useHealth } from '../hooks/useHealth.js';

const NAV_ITEMS = [
  { to: '/',          label: 'Home'      },
  { to: '/explorer',  label: 'Explorer'  },
  { to: '/predict',   label: 'Predict'   },
  { to: '/risk-map',  label: 'Risk Map'  },
  { to: '/trends',    label: 'Trends'    },
  { to: '/alerts',    label: 'Alerts'    },
  { to: '/admin',     label: 'Admin'     },
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { status, modelVersion } = useHealth();

  const statusLabel = status === 'online'   ? 'API online'
                    : status === 'offline'  ? 'API offline'
                    : 'Checking API…';

  return (
    <>
      <nav className="navbar" role="banner">
        <Link to="/" className="navbar-brand" aria-label="Flood Risk Predictor — home">
          <svg className="navbar-brand-icon" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <rect width="28" height="28" rx="6" fill="rgba(255,255,255,0.16)"/>
            <path d="M4 20 Q7 16 10 20 Q13 24 16 20 Q19 16 22 18" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" fill="none"/>
            <path d="M4 14 Q7 10 10 14 Q13 18 16 14 Q19 10 22 12" stroke="#93c5fd" strokeWidth="1.6" strokeLinecap="round" fill="none"/>
            <circle cx="14" cy="7.5" r="3" fill="#ffffff" opacity="0.95"/>
          </svg>
          Flood Risk Predictor
        </Link>

        <ul className="navbar-nav" role="list">
          {NAV_ITEMS.map(({ to, label }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) => `navbar-link${isActive ? ' active' : ''}`}
              >
                {label}
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="navbar-spacer" />

        <div className="navbar-status" aria-live="polite" aria-label={statusLabel}>
          <span className={`status-dot ${status}`} aria-hidden="true" />
          <span className="hide-mobile">{statusLabel}</span>
          {status === 'online' && modelVersion && (
            <span className="hide-mobile" style={{ color: 'rgba(255,255,255,0.55)', fontSize: '0.6875rem' }}>
              {modelVersion}
            </span>
          )}
        </div>

        <button
          className="navbar-menu-btn"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          onClick={() => setMenuOpen(o => !o)}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            {menuOpen
              ? <><path d="M18 6L6 18"/><path d="M6 6l12 12"/></>
              : <><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/></>
            }
          </svg>
        </button>
      </nav>

      <div
        id="mobile-menu"
        className={`navbar-mobile-menu${menuOpen ? ' open' : ''}`}
        role="navigation"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => `navbar-link${isActive ? ' active' : ''}`}
            onClick={() => setMenuOpen(false)}
          >
            {label}
          </NavLink>
        ))}
      </div>
    </>
  );
}
