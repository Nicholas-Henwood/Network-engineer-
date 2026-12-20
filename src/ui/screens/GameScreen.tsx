import { World } from '../../world/World';
import { Hud } from '../hud/Hud';
import { ExportReminder, MissionLayer } from '../mission/MissionLayer';
import { useGameClock } from '../clock';
import { useSoundEffects } from '../sound';

export default function GameScreen() {
  useGameClock();
  useSoundEffects();
  return (
    <div className="fixed inset-0" data-testid="game-screen">
      <World />
      <Hud />
      <MissionLayer />
      <ExportReminder />
    </div>
  );
}
