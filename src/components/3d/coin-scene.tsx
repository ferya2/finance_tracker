"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Float } from "@react-three/drei";
import { useMemo, useRef } from "react";
import { Group, type Mesh } from "three";
import { useThemeColors, type ThemeColors } from "./use-theme-colors";

export const FLOATING_COIN_COUNT = 4;

export interface FloatingCoin {
  x: number;
  y: number;
  z: number;
  scale: number;
  speed: number;
  phase: number;
}

/** Deterministic, data-free placement for the decorative floating coins. */
export function createFloatingCoins(
  count: number = FLOATING_COIN_COUNT,
  random: () => number = Math.random,
): FloatingCoin[] {
  return Array.from({ length: count }, () => ({
    x: (random() - 0.5) * 3.4,
    y: (random() - 0.5) * 2.2,
    z: (random() - 0.5) * 1.4,
    scale: 0.28 + random() * 0.24,
    speed: 0.4 + random() * 0.5,
    phase: random() * Math.PI * 2,
  }));
}

function Coin({
  scale,
  color,
  emissive,
  spin,
  opacity = 1,
}: {
  scale: number;
  color: string;
  emissive: string;
  spin: number;
  opacity?: number;
}) {
  const ref = useRef<Mesh>(null);

  useFrame((_, delta) => {
    if (!ref.current) return;
    ref.current.rotation.y += delta * spin;
  });

  return (
    <mesh ref={ref} scale={scale}>
      <cylinderGeometry args={[1, 1, 0.18, 48]} />
      <meshStandardMaterial
        color={color}
        emissive={emissive}
        emissiveIntensity={0.28}
        metalness={0.8}
        roughness={0.2}
        transparent={opacity < 1}
        opacity={opacity}
      />
    </mesh>
  );
}

function FloatingCoinMesh({
  coin,
  colors,
}: {
  coin: FloatingCoin;
  colors: ThemeColors;
}) {
  return (
    <Float
      speed={1.2 + coin.speed}
      rotationIntensity={0.35}
      floatIntensity={0.9}
    >
      <Coin
        scale={coin.scale}
        color={colors.accent}
        emissive={colors.primary}
        spin={coin.speed * 0.6}
        opacity={0.85}
      />
    </Float>
  );
}

function Scene() {
  const colors = useThemeColors();
  const coins = useMemo(() => createFloatingCoins(), []);
  const group = useRef<Group>(null);

  useFrame((state, delta) => {
    if (!group.current) return;
    group.current.rotation.y += delta * 0.14;
    group.current.rotation.x =
      Math.sin(state.clock.elapsedTime * 0.3) * 0.08;
  });

  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 4, 5]} intensity={1} />
      <directionalLight
        position={[-4, -1, 2]}
        intensity={0.35}
        color={colors.accent}
      />

      <group ref={group}>
        <Float speed={1.6} rotationIntensity={0.2} floatIntensity={0.7}>
          <Coin
            scale={0.92}
            color={colors.primary}
            emissive={colors.accent}
            spin={0.35}
          />
        </Float>

        {coins.map((coin, index) => (
          <group
            key={index}
            position={[coin.x, coin.y, coin.z]}
            rotation={[0, coin.phase, 0]}
          >
            <FloatingCoinMesh coin={coin} colors={colors} />
          </group>
        ))}
      </group>
    </>
  );
}

/** A light, decorative coin accent for the dashboard overview. */
export function CoinScene({ className }: { className?: string }) {
  return (
    <Canvas
      camera={{ position: [0, 0, 5], fov: 45 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      className={className}
      style={{ pointerEvents: "none" }}
    >
      <Scene />
    </Canvas>
  );
}
