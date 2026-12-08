import { useEffect, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001';

type AwarenessItem = { id: string; title: string; summary: string; source: string; sourceUrl: string };

type ContentResponse = { items: AwarenessItem[] };

type ConservationResponse = { activities: { id: string; title: string }[]; message: string };

export function ActionPage() {
  const [awareness, setAwareness] = useState<ContentResponse | null>(null);
  const [conservation, setConservation] = useState<ConservationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch(`${API_URL}/api/awareness`).then((response) => response.json()),
      fetch(`${API_URL}/api/conservation`).then((response) => response.json())
    ])
      .then(([awarenessResult, conservationResult]) => {
        setAwareness(awarenessResult);
        setConservation(conservationResult);
      })
      .catch((requestError: unknown) => setError(requestError instanceof Error ? requestError.message : 'Unable to load content'));
  }, []);

  return (
    <section className="feature-page awareness-page">
      <div className="feature-heading awareness-heading">
        <p className="feature-kicker">MARINE LITTER AWARENESS</p>
        <h2>Protect the water. Inspire action.</h2>
        <p>Learn why floating litter matters and follow verified guidance for coastal and marine environments.</p>
      </div>
      {error && <p className="page-message">{error}</p>}
      <div className="awareness-grid">
        {awareness?.items.map((item, index) => (
          <article className="awareness-card" key={item.id}>
            <div className="awareness-card-number">0{index + 1}</div>
            <div className="awareness-card-copy">
              <h3>{item.title}</h3>
              <p>{item.summary}</p>
              <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                Read verified source <span aria-hidden="true">→</span>
              </a>
            </div>
          </article>
        ))}
      </div>
      <div className="awareness-conservation">
        <div>
          <p className="feature-kicker">COMMUNITY ACTION</p>
          <h3>Conservation activities</h3>
        </div>
        <p>{conservation?.message || 'Loading verified activities...'}</p>
      </div>
    </section>
  );
}
