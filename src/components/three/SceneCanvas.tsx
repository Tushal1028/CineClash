'use client';
import { Canvas, useThree } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import { useEffect, type ReactNode } from 'react';
import { Vector3 } from 'three';

/** Transparent WebGL canvas with party lighting; the CSS backdrop shows through. */
export function SceneCanvas({
  children, camera = [0, 2.4, 8], target = [0, 1, 0], fov = 40, className = '', fitWidth,
}: {
  children: ReactNode; camera?: [number, number, number]; target?: [number, number, number]; fov?: number; className?: string;
  /** World width that must stay visible; the camera backs off on narrow screens. */
  fitWidth?: number;
}) {
  return (
    <Canvas className={className} dpr={[1, 1.75]} camera={{ position: camera, fov }} gl={{ alpha: true, antialias: true }} style={{ background: 'transparent' }}>
      <LookAt target={target} camera={camera} fov={fov} fitWidth={fitWidth} />
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#ffffff', '#8a5cff', 0.7]} />
      <directionalLight position={[4, 8, 6]} intensity={1.6} />
      <pointLight position={[-5, 3, 3]} intensity={18} color="#ff7ac8" />
      <pointLight position={[5, 2, 2]} intensity={14} color="#5ad0ff" />
      {children}
    </Canvas>
  );
}

function LookAt({ target, camera: base, fov, fitWidth }: { target: [number, number, number]; camera: [number, number, number]; fov: number; fitWidth?: number }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const dir = new Vector3(base[0] - target[0], base[1] - target[1], base[2] - target[2]);
    const baseDist = dir.length();
    const aspect = size.width / Math.max(size.height, 1);
    const need = fitWidth ? fitWidth / (2 * Math.tan((fov * Math.PI) / 360) * aspect) : 0;
    const dist = Math.max(baseDist, need);
    dir.normalize().multiplyScalar(dist).add(new Vector3(...target));
    camera.position.copy(dir);
    camera.lookAt(...target);
  }, [camera, size.width, size.height, base, target, fov, fitWidth]);
  return null;
}

/** Visible world width at `distance` from the camera (perspective, vertical fov in degrees). */
export function useVisibleWidth(distance: number, fov = 40): number {
  const size = useThree((s) => s.size);
  return 2 * Math.tan((fov * Math.PI) / 360) * distance * (size.width / size.height);
}

/** A glowing round stage. */
export function Platform({ radius = 3, color = '#7c3aed', glow = '#ff7ac8', y = 0, height = 0.18 }: { radius?: number; color?: string; glow?: string; y?: number; height?: number }) {
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, -height / 2, 0]} receiveShadow>
        <cylinderGeometry args={[radius, radius * 1.04, height, 48]} />
        <meshStandardMaterial color={color} roughness={0.4} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <ringGeometry args={[radius * 0.92, radius * 0.98, 64]} />
        <meshStandardMaterial color={glow} emissive={glow} emissiveIntensity={1.4} />
      </mesh>
    </group>
  );
}

const SHAPES = [
  { p: [-6, 3.8, -5], c: '#ffb020', s: 0.7, k: 'ico' },
  { p: [6, 4.2, -6], c: '#ff4fa3', s: 0.9, k: 'oct' },
  { p: [-3, 5.2, -8], c: '#2fb7ff', s: 0.6, k: 'tor' },
  { p: [3.5, 3.2, -4], c: '#7cdc3a', s: 0.5, k: 'ico' },
  { p: [0, 6, -9], c: '#b18cff', s: 1.0, k: 'oct' },
] as const;

/** Floating candy shapes for depth behind the characters. */
export function FloatingShapes() {
  return (
    <>
      {SHAPES.map((s, i) => (
        <Float key={i} speed={1.5 + i * 0.2} rotationIntensity={1.4} floatIntensity={1.8}>
          <mesh position={[...s.p]} scale={s.s}>
            {s.k === 'ico' ? <icosahedronGeometry args={[0.7, 0]} /> : s.k === 'oct' ? <octahedronGeometry args={[0.8, 0]} /> : <torusGeometry args={[0.6, 0.22, 12, 24]} />}
            <meshStandardMaterial color={s.c} roughness={0.35} emissive={s.c} emissiveIntensity={0.25} />
          </mesh>
        </Float>
      ))}
    </>
  );
}
