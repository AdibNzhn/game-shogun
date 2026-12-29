import '@fontsource/dotgothic16/latin-400.css';
import './ui/style.css';
import { loadLesson, loadLocal, newGame, setAside } from './game/state';
import type { GameState } from './game/types';
import { SpriteAtlas } from './render/spriteAtlas';
import { App, freshSeed } from './ui/app';

async function boot(root: HTMLElement): Promise<void> {
  const atlas = new SpriteAtlas();
  await atlas.load();
  let saved: GameState | null = null;
  let trouble = '';
  try {
    saved = loadLocal();
  } catch (error) {
    trouble = `Your saved village could not be read (${error instanceof Error ? error.message : 'unknown reason'}), so a new one has been started. The old save is kept beside it.`;
    setAside();
  }
  // Lessons in progress are picked up where they were left; the real village waits.
  const lesson = loadLesson();
  if (lesson) saved = lesson;
  const app = new App(root, atlas, saved ?? newGame(freshSeed()), saved === null);
  if (trouble) app.toast(trouble, 'bad');
  if (import.meta.env.DEV) (window as unknown as { game: App }).game = app;
  const loop = (now: number): void => {
    app.frame(now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

void boot(document.getElementById('app') as HTMLElement);
