import { noteName } from '@melodya/core';

export function App() {
  return (
    <main>
      <h1>Melodya</h1>
      <p>Middle C is {noteName(60)}.</p>
    </main>
  );
}
