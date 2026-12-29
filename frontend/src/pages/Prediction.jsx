/**
 * Prediction.jsx — Scenario workbench and accessible result dialog.
 */

import { useEffect, useRef, useState } from 'react';
import PredictionForm from '../components/PredictionForm.jsx';
import PredictionResult from '../components/PredictionResult.jsx';

export default function Prediction() {
  const [result, setResult] = useState(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialogRef = useRef(null);

  function handleResult(response, inputs, location) {
    if (response) {
      setResult({ response, inputs, location });
      setDialogOpen(true);
      return;
    }

    setResult(null);
    setDialogOpen(false);
  }

  function dismissResult() {
    setDialogOpen(false);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dialogOpen && !dialog.open) {
      dialog.showModal();
      dialog.scrollTop = 0;
    }
    if (!dialogOpen && dialog.open) dialog.close();
  }, [dialogOpen]);

  return (
    <main className="predict-stage">
      <div className="predict-inner">
        <header className="predict-header">
          <span className="predict-eyebrow">Scenario workspace</span>
          <h1>Flood risk estimate</h1>
          <p>Set rainfall and terrain inputs to explore how a scenario changes the model score.</p>
          <div className="predict-integrity-note">
            Synthetic benchmark model · Decision-support estimate. Not an official flood warning.
          </div>
        </header>

        <section className="predict-card" aria-label="Prediction parameters">
          <div className="predict-card-header">
            <div>
              <span className="card-title">Scenario inputs</span>
              <p>Use a selected district or enter a location manually.</p>
            </div>
          </div>
          <div className="card-body">
            <PredictionForm onResult={handleResult} />
          </div>
        </section>
      </div>

      {result && (
        <dialog
          ref={dialogRef}
          className="prediction-dialog"
          aria-labelledby="prediction-dialog-title"
          onClose={dismissResult}
          onKeyDown={event => {
            if (event.key === 'Escape') {
              event.preventDefault();
              dismissResult();
            }
          }}
          onClick={event => {
            if (event.target === event.currentTarget) dismissResult();
          }}
        >
          <div className="prediction-dialog-header">
            <div>
              <span className="predict-eyebrow">Estimate complete</span>
              <h2 id="prediction-dialog-title">Scenario result</h2>
            </div>
            <button
              type="button"
              className="prediction-dialog-close"
              onClick={dismissResult}
              aria-label="Close prediction result"
              autoFocus
            >
              ×
            </button>
          </div>
          <PredictionResult
            result={result.response}
            inputs={result.inputs}
            location={result.location}
          />
        </dialog>
      )}
    </main>
  );
}
