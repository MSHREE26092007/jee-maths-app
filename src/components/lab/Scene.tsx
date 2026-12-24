import Plot, { type PlotData } from "./Plot";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei/core/OrbitControls";
import { useRef } from "react";
import type { Group, PointLight } from "three";

function Ring({ radius, play }: { radius: number; play: boolean }) {
  const g = useRef<Group>(null),
    light = useRef<PointLight>(null);
  useFrame((state, dt) => {
    if (play) {
      g.current.rotation.z += Math.min(dt, 0.05) * 0.22;
      light.current.position.x = 3 * state.pointer.x - 2;
    }
  });
  return (
    <>
      <ambientLight intensity={0.6} />
      <pointLight
        ref={light}
        position={[-3, 3, 4]}
        color="#39eaff"
        intensity={85}
      />
      <pointLight position={[3, -1, 3]} color="#be64ff" intensity={90} />
      <group rotation={[0.65, 0, 0.49]}>
        <group ref={g}>
          <mesh>
            <torusGeometry args={[1.48, radius, 48, 96]} />
            <meshStandardMaterial
              color="#122259"
              metalness={0.35}
              roughness={0.45}
            />
          </mesh>
          <mesh>
            <torusGeometry args={[1.48, radius + 0.012, 32, 80]} />
            <meshStandardMaterial
              wireframe
              color="#89beff"
              emissive="#24409b"
              transparent
              opacity={0.66}
            />
          </mesh>
        </group>
      </group>
    </>
  );
}
export default function Scene({
  radius,
  play,
  lost,
  ready,
  plot,
}: {
  radius: number;
  play: boolean;
  lost: () => void;
  ready: () => void;
  plot?: PlotData;
}) {
  return (
    <Canvas
      dpr={[1, window.innerWidth < 600 ? 1 : 1.5]}
      frameloop={play ? "always" : "demand"}
      camera={{ position: [0, 0, 7], fov: 43 }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener("webglcontextlost", lost, {
          once: true,
        });
        ready();
      }}
    >
      {plot ? <Plot {...plot} /> : <Ring radius={radius} play={play} />}
      <OrbitControls
        makeDefault
        enablePan={false}
        minDistance={4}
        maxDistance={13}
        enableDamping={play}
      />
    </Canvas>
  );
}
