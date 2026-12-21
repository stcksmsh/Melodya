import { useEffect, useState } from 'react';
import { loadScore } from './notation/loadScore';
import { odeToJoy } from './songs';

export function App() {
  const [svg, setSvg] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    loadScore(odeToJoy.musicXml).then(
      (score) => setSvg(score.svg),
      (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)),
    );
  }, []);

  return (
    <main>
      <h1>{odeToJoy.title}</h1>
      {error !== undefined ? (
        <p role="alert">Could not load the score. {error}</p>
      ) : svg === undefined ? (
        <p>Loading the score…</p>
      ) : (
        <div dangerouslySetInnerHTML={{ __html: svg }} />
      )}
    </main>
  );
}
