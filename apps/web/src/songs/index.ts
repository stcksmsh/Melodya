import odeToJoyXml from './ode-to-joy.musicxml?raw';

export interface Song {
  readonly title: string;
  readonly musicXml: string;
}

export const odeToJoy: Song = { title: 'Ode to Joy', musicXml: odeToJoyXml };
