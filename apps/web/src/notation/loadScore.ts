import { readScore } from './readScore';
import type { Score } from './readScore';

/** Loads the notation engine, in chunks of its own, and reads the score with it. */
export async function loadScore(musicXml: string): Promise<Score> {
  const [{ default: createVerovioModule }, { VerovioToolkit }] = await Promise.all([
    import('verovio/wasm'),
    import('verovio/esm'),
  ]);
  return readScore(new VerovioToolkit(await createVerovioModule()), musicXml);
}
