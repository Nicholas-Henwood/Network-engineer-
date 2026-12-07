import { World } from '../../world/World';
import { Hud } from '../hud/Hud';

export default function GameScreen() {
  return (
    <div className="fixed inset-0" data-testid="game-screen">
      <World />
      <Hud />
    </div>
  );
}
