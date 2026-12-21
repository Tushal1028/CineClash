'use client';
import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { Icon } from '@/components/ui/Icon';
import type { AvatarConfig, Reaction } from '@shared/types';

export interface AvatarProps {
  config: AvatarConfig;
  name?: string;
  nameColor?: string;
  tag?: ReactNode; // small chip under the name (READY, CLUE GIVER…)
  reaction?: Reaction;
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  phase?: number; // desynchronises idle animations
  faded?: boolean; // disconnected players
  compact?: boolean;
}

const BUBBLE: Record<Reaction, { icon: string; color: string } | null> = {
  idle: null, laugh: { icon: 'laugh', color: '#f5a800' }, cheer: { icon: 'party', color: '#ff3f9a' }, think: { icon: 'brain', color: '#7c3aed' },
  surprise: { icon: 'alert', color: '#ff6a1a' }, wave: { icon: 'hand', color: '#2a7bff' },
};
const dark = '#1b1140';

/** A procedural "bean" character: capsule body, hair, outfit, accessory and a reactive face. */
export function Avatar({
  config, name, nameColor, tag, reaction = 'idle', position = [0, 0, 0], rotationY = 0, scale = 1, phase = 0, faded, compact,
}: AvatarProps) {
  const root = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const eyeL = useRef<THREE.Group>(null);
  const eyeR = useRef<THREE.Group>(null);
  const smile = useRef<THREE.Mesh>(null);
  const open = useRef<THREE.Mesh>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const cur = useRef({ y: 0, tz: 0, a: 0.25, ax: 0, eyeOpen: 1, mouthOpen: 0, sy: 1 });
  const seed = useMemo(() => Math.random() * 10, []);

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime + phase + seed;
    const c = cur.current;
    const d = (v: number, target: number, lambda = 10) => THREE.MathUtils.damp(v, target, lambda, dt);
    let y = Math.sin(t * 2) * 0.03, tz = 0, a = 0.25 + Math.sin(t * 2) * 0.06, ax = 0, eye = 1, mouth = 0, sy = 1;
    switch (reaction) {
      case 'cheer': y = Math.abs(Math.sin(t * 7)) * 0.35; a = 2.6 + Math.sin(t * 14) * 0.3; mouth = 1; eye = 0.25; break;
      case 'laugh': y = Math.abs(Math.sin(t * 12)) * 0.1; tz = Math.sin(t * 26) * 0.06; a = 0.7; mouth = 1; eye = 0.1; break;
      case 'think': tz = 0.12; a = 0.3; ax = -1.6; eye = 0.8; break;
      case 'surprise': y = 0.12; sy = 1.1; a = 1.5; mouth = 0.7; eye = 1.4; break;
      case 'wave': a = 0.25; break;
    }
    c.y = d(c.y, y, 14); c.tz = d(c.tz, tz); c.a = d(c.a, a); c.ax = d(c.ax, ax); c.eyeOpen = d(c.eyeOpen, eye, 18);
    c.mouthOpen = d(c.mouthOpen, mouth, 14); c.sy = d(c.sy, sy);
    const blink = Math.sin(t * 1.3) > 0.985 ? 0.1 : 1;

    if (root.current) root.current.position.y = c.y;
    if (tilt.current) { tilt.current.rotation.z = c.tz; tilt.current.scale.set(1 / Math.sqrt(c.sy), c.sy, 1 / Math.sqrt(c.sy)); }
    if (armL.current) { armL.current.rotation.z = -c.a; armL.current.rotation.x = 0; }
    if (armR.current) {
      armR.current.rotation.z = reaction === 'wave' ? 2.5 + Math.sin(t * 9) * 0.45 : c.a;
      armR.current.rotation.x = c.ax;
    }
    const ex = (side: 'l' | 'r') => {
      let k = c.eyeOpen * blink;
      if (config.face === 'cool') k *= 0.6;
      if (config.face === 'wink' && side === 'r') k = 0.1;
      return k;
    };
    const goofy = config.face === 'goofy';
    if (eyeL.current) eyeL.current.scale.set(goofy ? 1.3 : 1, Math.max(0.08, ex('l')) * (goofy ? 1.3 : 1), 1);
    if (eyeR.current) eyeR.current.scale.set(goofy ? 0.8 : 1, Math.max(0.08, ex('r')) * (goofy ? 0.8 : 1), 1);
    if (smile.current) { smile.current.visible = c.mouthOpen < 0.25; smile.current.scale.setScalar(config.face === 'goofy' ? 1.3 : 1); }
    if (open.current) { open.current.visible = c.mouthOpen >= 0.25; open.current.scale.set(0.75 + c.mouthOpen * 0.8, 0.5 + c.mouthOpen * 0.7, 0.6); }
    if (shadow.current) shadow.current.scale.setScalar(Math.max(0.6, 1 - c.y * 0.9));
  });

  const body = config.color;
  const bubble = BUBBLE[reaction];

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <circleGeometry args={[0.62, 24]} />
        <meshBasicMaterial color="#000" transparent opacity={faded ? 0.1 : 0.28} />
      </mesh>
      <group ref={root}>
        <group position={[0, 0.92, 0]}>
          <group ref={tilt}>
            <mesh castShadow>
              <capsuleGeometry args={[0.45, 0.6, 8, 24]} />
              <meshStandardMaterial color={body} roughness={0.45} transparent={faded} opacity={faded ? 0.35 : 1} />
            </mesh>
            <Outfit config={config} />
            {/* feet */}
            {[-0.2, 0.2].map((x) => (
              <mesh key={x} position={[x, -0.83, 0.07]} scale={[1, 0.7, 1.35]}>
                <sphereGeometry args={[0.16, 14, 12]} />
                <meshStandardMaterial color={dark} roughness={0.6} />
              </mesh>
            ))}
            {/* arms */}
            <group ref={armL} position={[-0.47, 0.25, 0]}>
              <mesh position={[0, -0.22, 0]}>
                <capsuleGeometry args={[0.1, 0.26, 6, 12]} />
                <meshStandardMaterial color={body} roughness={0.45} />
              </mesh>
            </group>
            <group ref={armR} position={[0.47, 0.25, 0]}>
              <mesh position={[0, -0.22, 0]}>
                <capsuleGeometry args={[0.1, 0.26, 6, 12]} />
                <meshStandardMaterial color={body} roughness={0.45} />
              </mesh>
            </group>
            {/* face */}
            <group position={[0, 0.38, 0.4]}>
              {[-0.16, 0.16].map((x, i) => (
                <group key={x} ref={i === 0 ? eyeL : eyeR} position={[x, 0, 0]}>
                  <mesh scale={[1, 1.2, 0.5]}>
                    <sphereGeometry args={[0.1, 14, 12]} />
                    <meshStandardMaterial color="#fff" roughness={0.2} />
                  </mesh>
                  <mesh position={[0, reaction === 'think' ? 0.03 : -0.005, 0.045]}>
                    <sphereGeometry args={[0.05, 10, 10]} />
                    <meshStandardMaterial color={dark} />
                  </mesh>
                </group>
              ))}
              {[-0.27, 0.27].map((x) => (
                <mesh key={x} position={[x, -0.1, -0.02]} scale={[1, 0.6, 0.3]}>
                  <sphereGeometry args={[0.07, 10, 8]} />
                  <meshStandardMaterial color="#ff7aa8" transparent opacity={0.65} />
                </mesh>
              ))}
              <mesh ref={smile} position={[0, -0.12, 0.02]} rotation={[0, 0, Math.PI]}>
                <torusGeometry args={[0.09, 0.022, 8, 16, Math.PI]} />
                <meshStandardMaterial color={dark} />
              </mesh>
              <mesh ref={open} position={[0, -0.17, 0.02]} visible={false}>
                <sphereGeometry args={[0.1, 14, 12]} />
                <meshStandardMaterial color="#5a0f2e" />
              </mesh>
            </group>
            <Hair config={config} />
            <Accessory config={config} />
          </group>
        </group>
      </group>

      {name && (
        <Html position={[0, -0.12, 0]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className="flex flex-col items-center gap-1" style={{ opacity: faded ? 0.6 : 1 }}>
            <div
              className={`whitespace-nowrap rounded-full font-bold text-white shadow-lg ${compact ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-0.5 text-sm'}`}
              style={{ background: nameColor ?? body, border: '2px solid rgba(255,255,255,.85)', textShadow: '0 1px 0 rgba(0,0,0,.35)' }}
            >
              {name}
            </div>
            {tag}
          </div>
        </Html>
      )}
      {bubble && (
        <Html position={[0, 2.5, 0]} center zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
          <div key={reaction} className="bubble-rise relative grid h-11 w-11 place-items-center rounded-full bg-white shadow-lg" style={{ border: `3px solid ${bubble.color}`, color: bubble.color }}>
            <Icon name={bubble.icon} size={24} />
            <span className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 bg-white" style={{ borderRight: `3px solid ${bubble.color}`, borderBottom: `3px solid ${bubble.color}` }} />
          </div>
        </Html>
      )}
    </group>
  );
}

function Outfit({ config }: { config: AvatarConfig }) {
  const c = config.outfitColor;
  return (
    <group>
      <mesh position={[0, -0.09, 0]}>
        <cylinderGeometry args={[0.458, 0.458, 0.42, 28]} />
        <meshStandardMaterial color={c} roughness={0.6} />
      </mesh>
      <mesh position={[0, -0.3, 0]}>
        <sphereGeometry args={[0.458, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <meshStandardMaterial color={c} roughness={0.6} />
      </mesh>
      {config.outfit === 'stripes' &&
        [0.02, -0.17].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <cylinderGeometry args={[0.463, 0.463, 0.06, 28]} />
            <meshStandardMaterial color="#fff" roughness={0.6} />
          </mesh>
        ))}
      {config.outfit === 'overalls' && (
        <>
          {[-0.2, 0.2].map((x) => (
            <mesh key={x} position={[x, 0.12, 0.4]} rotation={[0.2, 0, 0]}>
              <boxGeometry args={[0.07, 0.34, 0.04]} />
              <meshStandardMaterial color={c} />
            </mesh>
          ))}
          <mesh position={[0, -0.08, 0.455]}>
            <boxGeometry args={[0.22, 0.16, 0.03]} />
            <meshStandardMaterial color="#fff" opacity={0.85} transparent />
          </mesh>
        </>
      )}
    </group>
  );
}

function Hair({ config }: { config: AvatarConfig }) {
  const m = <meshStandardMaterial color={config.hairColor} roughness={0.7} />;
  const cap = (theta: number, r = 0.48) => (
    <mesh position={[0, 0.3, -0.01]}>
      <sphereGeometry args={[r, 20, 12, 0, Math.PI * 2, 0, theta]} />
      {m}
    </mesh>
  );
  switch (config.hair) {
    case 'tuft':
      return (
        <group>
          {cap(0.75)}
          <mesh position={[0.03, 0.86, 0]} rotation={[0, 0, -0.4]}><coneGeometry args={[0.09, 0.3, 10]} />{m}</mesh>
          <mesh position={[-0.07, 0.84, 0]} rotation={[0, 0, 0.5]}><coneGeometry args={[0.07, 0.24, 10]} />{m}</mesh>
        </group>
      );
    case 'spikes':
      return (
        <group>
          {cap(0.85)}
          {Array.from({ length: 6 }, (_, i) => {
            const a = (i / 6) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(a) * 0.24, 0.8, Math.sin(a) * 0.24 - 0.02]} rotation={[Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]}>
                <coneGeometry args={[0.1, 0.3, 8]} />{m}
              </mesh>
            );
          })}
        </group>
      );
    case 'bob':
      return (
        <group>
          {cap(1.0, 0.5)}
          {[-0.43, 0.43].map((x) => (
            <mesh key={x} position={[x, 0.18, -0.06]} scale={[0.5, 1.3, 0.9]}>
              <sphereGeometry args={[0.2, 14, 12]} />{m}
            </mesh>
          ))}
        </group>
      );
    case 'mohawk':
      return (
        <group>
          {Array.from({ length: 5 }, (_, i) => (
            <mesh key={i} position={[0, 0.78 - Math.abs(i - 2) * 0.05, -0.2 + i * 0.1]} rotation={[0.25 * (i - 2), 0, 0]}>
              <coneGeometry args={[0.09, 0.32 - Math.abs(i - 2) * 0.04, 8]} />{m}
            </mesh>
          ))}
        </group>
      );
    case 'afro':
      return (
        <mesh position={[0, 0.6, -0.22]}>
          <sphereGeometry args={[0.6, 22, 18]} />{m}
        </mesh>
      );
    default:
      return null;
  }
}

function Accessory({ config }: { config: AvatarConfig }) {
  switch (config.accessory) {
    case 'glasses':
      return (
        <group position={[0, 0.38, 0.46]}>
          {[-0.16, 0.16].map((x) => (
            <mesh key={x} position={[x, 0, 0]}><torusGeometry args={[0.1, 0.02, 8, 20]} /><meshStandardMaterial color="#222" /></mesh>
          ))}
          <mesh><boxGeometry args={[0.1, 0.02, 0.02]} /><meshStandardMaterial color="#222" /></mesh>
        </group>
      );
    case 'shades':
      return (
        <group position={[0, 0.38, 0.46]}>
          {[-0.16, 0.16].map((x) => (
            <mesh key={x} position={[x, 0, 0]}><boxGeometry args={[0.2, 0.12, 0.04]} /><meshStandardMaterial color="#111" roughness={0.2} /></mesh>
          ))}
          <mesh><boxGeometry args={[0.14, 0.025, 0.03]} /><meshStandardMaterial color="#111" /></mesh>
        </group>
      );
    case 'crown':
      return (
        <group position={[0, 0.78, 0]}>
          <mesh><cylinderGeometry args={[0.26, 0.28, 0.12, 20]} /><meshStandardMaterial color="#ffd23f" metalness={0.6} roughness={0.25} /></mesh>
          {Array.from({ length: 5 }, (_, i) => {
            const a = (i / 5) * Math.PI * 2;
            return (
              <mesh key={i} position={[Math.cos(a) * 0.23, 0.13, Math.sin(a) * 0.23]}>
                <coneGeometry args={[0.06, 0.16, 6]} /><meshStandardMaterial color="#ffd23f" metalness={0.6} roughness={0.25} />
              </mesh>
            );
          })}
        </group>
      );
    case 'cap':
      return (
        <group position={[0, 0.3, 0]}>
          <mesh><sphereGeometry args={[0.5, 20, 12, 0, Math.PI * 2, 0, 1.05]} /><meshStandardMaterial color="#e8344d" roughness={0.5} /></mesh>
          <mesh position={[0, 0.2, 0.5]} rotation={[0.15, 0, 0]}><boxGeometry args={[0.46, 0.04, 0.3]} /><meshStandardMaterial color="#b8182f" /></mesh>
        </group>
      );
    case 'headphones':
      return (
        <group position={[0, 0.3, 0]}>
          <mesh><torusGeometry args={[0.49, 0.04, 8, 28, Math.PI]} /><meshStandardMaterial color="#333" /></mesh>
          {[-0.5, 0.5].map((x) => (
            <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.14, 0.14, 0.12, 16]} /><meshStandardMaterial color="#ff4fa3" />
            </mesh>
          ))}
        </group>
      );
    case 'bowtie':
      return (
        <group position={[0, 0.06, 0.45]}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.09, 0, 0]} rotation={[0, 0, (-s * Math.PI) / 2]}>
              <coneGeometry args={[0.08, 0.16, 8]} /><meshStandardMaterial color="#ff2d55" />
            </mesh>
          ))}
          <mesh><sphereGeometry args={[0.04, 8, 8]} /><meshStandardMaterial color="#c4163a" /></mesh>
        </group>
      );
    case 'antenna':
      return (
        <group position={[0, 0.75, 0]}>
          <mesh position={[0, 0.15, 0]}><cylinderGeometry args={[0.015, 0.015, 0.3, 6]} /><meshStandardMaterial color="#888" /></mesh>
          <mesh position={[0, 0.34, 0]}><sphereGeometry args={[0.07, 12, 12]} /><meshStandardMaterial color="#7cffcb" emissive="#2ee6a8" emissiveIntensity={1.5} /></mesh>
        </group>
      );
    default:
      return null;
  }
}
