'use client';
import { useEffect, useMemo, useState } from 'react';
import { Html } from '@react-three/drei';
import { COLOR_HEX } from '@shared/avatar';
import type { AvatarConfig, Player, Reaction } from '@shared/types';
import { Icon } from '@/components/ui/Icon';
import { Avatar } from './Avatar';
import { FloatingShapes, Platform, SceneCanvas, useVisibleWidth } from './SceneCanvas';

// ───────────── Home: a gang of characters hanging out ─────────────

const CAST: AvatarConfig[] = [
  { color: COLOR_HEX[0], hair: 'tuft', hairColor: '#5a3825', outfit: 'stripes', outfitColor: '#2a7bff', accessory: 'none', face: 'happy' },
  { color: COLOR_HEX[5], hair: 'spikes', hairColor: '#ff5fa8', outfit: 'tee', outfitColor: '#ffe135', accessory: 'shades', face: 'cool' },
  { color: COLOR_HEX[3], hair: 'none', hairColor: '#000', outfit: 'overalls', outfitColor: '#9b6bff', accessory: 'crown', face: 'goofy' },
  { color: COLOR_HEX[1], hair: 'afro', hairColor: '#2b1b17', outfit: 'tee', outfitColor: '#17c3c3', accessory: 'headphones', face: 'wink' },
  { color: COLOR_HEX[6], hair: 'bob', hairColor: '#e8c15a', outfit: 'stripes', outfitColor: '#ff5448', accessory: 'glasses', face: 'happy' },
  { color: COLOR_HEX[4], hair: 'mohawk', hairColor: '#ff6a3d', outfit: 'overalls', outfitColor: '#ff5fa8', accessory: 'bowtie', face: 'goofy' },
];
const NAMES = ['Pixel', 'Zazu', 'Mochi', 'Ziggy', 'Juno', 'Tango'];
const MOODS: Reaction[] = ['laugh', 'cheer', 'wave', 'think', 'surprise', 'idle', 'idle'];

function HomeCast() {
  const width = useVisibleWidth(9.5);
  const count = width < 9 ? 4 : 6;
  const [moods, setMoods] = useState<Reaction[]>(() => CAST.map(() => 'idle'));
  useEffect(() => {
    const id = setInterval(() => {
      setMoods(CAST.map((_, i) => (i % 2 === 0 ? MOODS[Math.floor(Math.random() * MOODS.length)] : 'idle')));
      // partner answers a beat later → feels like they're interacting
      setTimeout(() => setMoods((m) => m.map((x, i) => (i % 2 === 1 ? (m[i - 1] === 'laugh' ? 'laugh' : m[i - 1] === 'cheer' ? 'cheer' : 'surprise') : x))), 700);
    }, 3200);
    return () => clearInterval(id);
  }, []);
  const span = Math.min(width - 2.2, 12.5);
  return (
    <>
      {CAST.slice(0, count).map((cfg, i) => {
        const x = -span / 2 + (span * i) / (count - 1);
        const pairLeft = i % 2 === 0;
        return (
          <Avatar
            key={i} config={cfg} name={NAMES[i]} position={[x, 0, i % 2 === 0 ? 0.3 : -0.2]}
            rotationY={(pairLeft ? 1 : -1) * 0.55} reaction={moods[i]} phase={i * 1.3} scale={1.05}
          />
        );
      })}
    </>
  );
}

export function HomeStage() {
  return (
    <SceneCanvas camera={[0, 2.6, 9.5]} target={[0, 1.2, 0]}>
      <FloatingShapes />
      <Platform radius={9} color="#5b2fbf" glow="#ff7ac8" />
      <HomeCast />
    </SceneCanvas>
  );
}

// ───────────── Lobby: a circle of players ─────────────

function ReadyTag({ ready, host, connected }: { ready: boolean; host: boolean; connected: boolean }) {
  const [icon, text, bg] = !connected ? ['wifioff', 'Reconnecting', '#6b7280'] : host ? ['crown', 'Host', '#e08a00'] : ready ? ['check', 'Ready', '#16a34a'] : ['hourglass', 'Not ready', '#ea580c'];
  return (
    <div className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white" style={{ background: bg, border: '2px solid #fff' }}>
      <Icon name={icon} size={11} strokeWidth={3} /> {text}
    </div>
  );
}

export function LobbyStage({ players, hostId, myId, mini = false }: { players: Player[]; hostId: string; myId: string; mini?: boolean }) {
  return (
    <SceneCanvas camera={mini ? [0, 5.5, 8.5] : [0, 5.2, 9]} target={[0, 0.6, 0]} fov={mini ? 42 : 40} fitWidth={2 * (Math.min(3.9, 1.5 + Math.max(players.length, 1) * 0.28) + 2.2)}>
      <FloatingShapes />
      <LobbyRing players={players} hostId={hostId} myId={myId} mini={mini} />
    </SceneCanvas>
  );
}

function LobbyRing({ players, hostId, myId, mini }: { players: Player[]; hostId: string; myId: string; mini: boolean }) {
  const n = Math.max(players.length, 1);
  const radius = Math.min(3.9, 1.5 + n * 0.28);
  // "me" sits at the front; everyone else goes around the circle.
  const ordered = useMemo(() => [...players.filter((p) => p.id === myId), ...players.filter((p) => p.id !== myId)], [players, myId]);
  return (
    <>
      <Platform radius={radius + 1.6} color="#2a8bd6" glow="#7cffcb" />
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[radius * 0.45, 40]} />
        <meshStandardMaterial color="#ffd23f" emissive="#ffb020" emissiveIntensity={0.8} />
      </mesh>
      {ordered.map((p, i) => {
        // Small groups sit side by side in a front arc; bigger groups form the full ring.
        const a = n <= 3 ? Math.PI / 2 + (i - (n - 1) / 2) * 1.3 : Math.PI / 2 + (i / n) * Math.PI * 2;
        const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
        return (
          <Avatar
            key={p.id} config={p.avatar} name={p.id === myId ? `${p.name} (you)` : p.name} position={[x, 0, z]}
            rotationY={Math.atan2(-x, -z)} reaction={p.reaction ?? (p.ready ? 'cheer' : 'idle')} phase={i * 0.9}
            faded={!p.connected} compact={mini || n > 7}
            tag={mini ? undefined : <ReadyTag ready={p.ready} host={p.id === hostId} connected={p.connected} />}
          />
        );
      })}
    </>
  );
}

// ───────────── Game / Reveal: the audience arc + a podium for the clue giver ─────────────

export function PlayersStage({ players, clueGiverId, myId, tagFor }: {
  players: Player[]; clueGiverId: string; myId: string; tagFor?: (p: Player) => React.ReactNode;
}) {
  return (
    <SceneCanvas camera={[0, 2.8, 6.8]} target={[0, 1.25, 0]} fov={38}>
      <FloatingShapes />
      <PlayersArc players={players} clueGiverId={clueGiverId} myId={myId} tagFor={tagFor} />
    </SceneCanvas>
  );
}

function PlayersArc({ players, clueGiverId, myId, tagFor }: { players: Player[]; clueGiverId: string; myId: string; tagFor?: (p: Player) => React.ReactNode }) {
  const width = useVisibleWidth(7.6, 38);
  const giver = players.find((p) => p.id === clueGiverId);
  const others = players.filter((p) => p.id !== clueGiverId);
  // With many players, seat them in two tiers (like bleachers) so names never collide.
  const tiered = others.length >= 5;
  const spacing = tiered ? Math.min(1.5, (width - 2.4) / Math.max(others.length - 1, 1)) : Math.min(1.7, (width - 2) / Math.max(others.length, 1));
  const compact = tiered || spacing < 1.3;
  return (
    <>
      <Platform radius={Math.max(8, width * 0.6)} color="#3a1d86" glow="#b18cff" y={-0.02} />
      {giver && (
        <group>
          <Platform radius={1.25} color="#ffb020" glow="#fff3b0" y={0.35} height={0.4} />
          <Avatar
            config={giver.avatar} name={giver.name} position={[0, 0.35, 1.2]} scale={1.15} reaction={giver.reaction}
            faded={!giver.connected} nameColor="#ff4fa3" compact={compact}
          />
        </group>
      )}
      {others.map((p, i) => {
        const row = tiered ? i % 2 : 0;
        // A lone guesser sits beside the podium instead of hiding behind the clue giver.
        const x = others.length === 1 ? 2.6 : (i - (others.length - 1) / 2) * (others.length === 2 ? Math.max(spacing, 2.6) : spacing);
        const y = row * 0.7;
        const z = -1.4 - row * 1.1;
        return (
          <group key={p.id}>
            {row === 1 && (
              <mesh position={[x, y / 2 - 0.02, z]}>
                <boxGeometry args={[1.1, y, 1.1]} />
                <meshStandardMaterial color="#5b2fbf" roughness={0.5} />
              </mesh>
            )}
            <Avatar
              config={p.avatar} name={p.id === myId ? `${p.name} (you)` : p.name} position={[x, y, z]} scale={0.85}
              rotationY={-x * 0.05} reaction={p.reaction} phase={i * 0.7} faded={!p.connected} compact={compact} tag={tagFor?.(p)}
            />
          </group>
        );
      })}
    </>
  );
}

// ───────────── Final: podium ─────────────

export function PodiumStage({ ranked }: { ranked: Player[] }) {
  return (
    <SceneCanvas camera={[0, 3, 10]} target={[0, 1.6, 0]} fov={40}>
      <FloatingShapes />
      <PodiumScene ranked={ranked} />
    </SceneCanvas>
  );
}

function PodiumScene({ ranked }: { ranked: Player[] }) {
  const width = useVisibleWidth(10);
  const slots: { rank: number; x: number; h: number; color: string }[] = [
    { rank: 0, x: 0, h: 1.8, color: '#ffd23f' },
    { rank: 1, x: -2.1, h: 1.2, color: '#d7dde8' },
    { rank: 2, x: 2.1, h: 0.8, color: '#e0925a' },
  ];
  const rest = ranked.slice(3);
  const spread = Math.min(1.4, (width - 2) / Math.max(rest.length, 1));
  return (
    <>
      <Platform radius={Math.max(9, width * 0.6)} color="#4a1d96" glow="#ffd23f" />
      {slots.map(({ rank, x, h, color }) => {
        const p = ranked[rank];
        if (!p) return null;
        return (
          <group key={rank} position={[x, 0, 0]}>
            <mesh position={[0, h / 2, 0]}>
              <boxGeometry args={[1.8, h, 1.6]} />
              <meshStandardMaterial color={color} roughness={0.35} metalness={0.2} />
            </mesh>
            <Html position={[0, h / 2, 0.82]} center style={{ pointerEvents: 'none' }}>
              <div className="text-3xl font-bold text-ink drop-shadow">{rank + 1}</div>
            </Html>
            <Avatar
              config={{ ...p.avatar, accessory: rank === 0 ? 'crown' : p.avatar.accessory }} name={p.name} position={[0, h, 0]}
              reaction={rank === 0 ? 'cheer' : rank === 1 ? 'wave' : 'laugh'} scale={rank === 0 ? 1.15 : 1} phase={rank} nameColor={color === '#ffd23f' ? '#e08a00' : undefined}
            />
          </group>
        );
      })}
      {rest.map((p, i) => (
        <Avatar
          key={p.id} config={p.avatar} name={p.name} position={[(i - (rest.length - 1) / 2) * spread, 0, 2.6]} scale={0.7}
          reaction={i % 2 ? 'surprise' : 'think'} phase={i} compact
        />
      ))}
    </>
  );
}
