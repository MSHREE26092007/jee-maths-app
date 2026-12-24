import { Line } from "@react-three/drei/core/Line";

export type PlotData = {
  index: number;
  x: number;
  angle: number;
  upper: number;
  h: number;
  probability: number[];
  f: (x: number) => number;
  m: number;
  Y: number;
};
const blue = "#59dcff",
  gold = "#ffd47d";
export default function Plot({
  index,
  x,
  angle,
  upper,
  h,
  probability,
  f,
  m,
  Y,
}: PlotData) {
  const curve = index === 5 ? (v: number) => v * v : f;
  const pos = index === 5 ? 1 : x;
  const slope = index === 5 ? 2 + h : m;
  const height = (v: number) => (v * 2) / Y;
  const sample = (v: number) =>
    [v * 0.72, height(curve(v)), 0] as [number, number, number];
  return (
    <group rotation={[0.24, -0.36, 0]}>
      <ambientLight intensity={1.4} />
      <pointLight position={[2, 4, 5]} intensity={55} />
      <gridHelper args={[5, 10, "#638bdb", "#283f74"]} />
      {index !== 7 && (
        <Line
          points={[
            [0, -2, 0],
            [0, 2, 0],
          ]}
          color="#96adff"
        />
      )}
      {[1, 2, 5].includes(index) && (
        <>
          <Line
            points={Array.from({ length: 101 }, (_, i) => sample(i * 0.06 - 3))}
            color={blue}
            lineWidth={3}
          />
          {index === 2 ? (
            Array.from({ length: 24 }, (_, i) => {
              const v = ((i + 0.5) * upper) / 24,
                y = height(f(v));
              return (
                <mesh key={i} position={[v * 0.72, y / 2, 0]}>
                  <boxGeometry args={[upper * 0.029, Math.abs(y), 0.4]} />
                  <meshStandardMaterial color={y < 0 ? "#bf87ff" : gold} />
                </mesh>
              );
            })
          ) : (
            <>
              <Line
                points={[-1, 1].map(
                  (d) =>
                    [(pos + d) * 0.72, height(curve(pos) + slope * d), 0] as [
                      number,
                      number,
                      number,
                    ],
                )}
                color={gold}
                lineWidth={3}
              />
              {(index === 5 ? [1, 1 + h] : [pos]).map((v) => (
                <mesh key={v} position={sample(v)}>
                  <sphereGeometry args={[0.065, 12, 12]} />
                  <meshBasicMaterial color={gold} />
                </mesh>
              ))}
            </>
          )}
        </>
      )}
      {index === 3 &&
        [0, angle].map((a, i) => (
          <group key={i} rotation={[0, -a, 0]}>
            <Line
              points={[
                [0, 0, 0],
                [1.85, 0, 0],
              ]}
              color={i ? gold : blue}
              lineWidth={4}
            />
            <mesh position={[1.9, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[0.1, 0.2]} />
              <meshBasicMaterial color={i ? gold : blue} />
            </mesh>
          </group>
        ))}
      {index === 4 &&
        [-0.5, 0.5].map((z) => (
          <group key={z}>
            <Line
              points={[
                [0, 0, z],
                [1, 0, z],
                [1 + x, 1, z],
                [x, 1, z],
                [0, 0, z],
              ]}
              color={blue}
              lineWidth={3}
            />
            {[0, 1].map((y) =>
              [0, 1].map((u) => (
                <Line
                  key={u}
                  points={[
                    [u + x * y, y, -0.5],
                    [u + x * y, y, 0.5],
                  ]}
                  color={gold}
                  lineWidth={2}
                />
              )),
            )}
          </group>
        ))}
      {index === 6 && (
        <group scale={0.75}>
          <mesh position={[x, 0, 0]}>
            <sphereGeometry args={[1, 28, 20]} />
            <meshStandardMaterial
              color={blue}
              wireframe
              transparent
              opacity={0.32}
            />
          </mesh>
          <Line
            points={Array.from(
              { length: 101 },
              (_, i) =>
                [
                  x + Math.cos((i * Math.PI) / 50),
                  Math.sin((i * Math.PI) / 50),
                  0,
                ] as [number, number, number],
            )}
            color={gold}
            lineWidth={3}
          />
        </group>
      )}
      {index === 7 &&
        probability.map((p, k) => (
          <mesh key={k} position={[(k - 2.5) * 0.72, p, 0]}>
            <boxGeometry args={[0.56, 2 * p, 0.6]} />
            <meshStandardMaterial color={k >= 3 ? gold : blue} />
          </mesh>
        ))}
    </group>
  );
}
