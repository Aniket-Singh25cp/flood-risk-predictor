/**
 * Prediction.jsx — Full-width prediction workbench over ground river cover.
 * No "No prediction yet" empty placeholder; form fills the page cleanly.
 */

import { useState } from 'react';
import PredictionForm from '../components/PredictionForm.jsx';
import PredictionResult from '../components/PredictionResult.jsx';

export default function Prediction() {
  const [result, setResult] = useState(null);

  function handleResult(res) {
    setResult(res);
  }

  return (
    <main className="predict-stage">
      <div className="predict-inner">
        <header style={{ marginBottom: 'var(--space-4)', color: '#ffffff' }}>
          <h1 style={{ color: '#ffffff', marginBottom: 4 }}>Flood Risk Prediction</h1>
          <p style={{ color: 'rgba(241, 245, 249, 0.88)', fontSize: '0.9rem' }}>
            Explore a synthetic-trained model estimate. It is not validated against observed district flood outcomes or an official warning.
          </p>
        </header>

        {/* Full-width translucent form panel */}
        <section className="predict-card" aria-label="Prediction parameters">
          <div className="predict-card-header">
            <span className="card-title">Input Parameters</span>
          </div>
          <div className="card-body">
            <PredictionForm onResult={handleResult} />
          </div>
        </section>

        {/* Result panel — rendered only when a prediction is returned */}
        {result && (
          <section className="predict-card" style={{ marginTop: 'var(--space-4)' }} aria-label="Prediction output">
            <div className="predict-card-header">
              <span className="card-title">Prediction Result</span>
              <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                {new Date().toLocaleTimeString('en-IN', { timeStyle: 'short' })}
              </span>
            </div>
            <PredictionResult result={result} />
          </section>
        )}

        {!result && (
          <div className="disclaimer" role="note" style={{ marginTop: 'var(--space-4)', background: 'rgba(255, 251, 235, 0.92)' }}>
            <span className="disclaimer-icon" aria-hidden="true">⚠</span>
            <span>Synthetic benchmark model. Decision-support estimate only; not an official flood warning or validated district forecast.</span>
          </div>
        )}
      </div>
    </main>
  );
}
