import { useMemo } from 'react';
import { textTexture } from './textures';

/** A flat text label. `facing` is the direction the readable side faces. */
export function Label(props: {
  text: string;
  position: [number, number, number];
  height: number;
  facing: 'up' | 'front' | 'rear';
  colour?: string;
  background?: string;
}) {
  const { texture, aspect } = useMemo(
    () =>
      textTexture(props.text, {
        size: 64,
        colour: props.colour ?? '#ffffff',
        ...(props.background ? { background: props.background } : {}),
      }),
    [props.text, props.colour, props.background],
  );
  const rotation: [number, number, number] =
    props.facing === 'up'
      ? [-Math.PI / 2, 0, 0]
      : props.facing === 'rear'
        ? [0, Math.PI, 0]
        : [0, 0, 0];
  return (
    <mesh position={props.position} rotation={rotation} renderOrder={2}>
      <planeGeometry args={[props.height * aspect, props.height]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
