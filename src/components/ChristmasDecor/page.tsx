import type { CSSProperties } from "react";
import styles from "./styles.module.css";

const SNOWFLAKES = Array.from({ length: 36 }, (_, index) => ({
  left: (index * 29 + 7) % 100,
  size: 4 + ((index * 7) % 8),
  delay: -((index * 1.37) % 15),
  duration: 10 + ((index * 11) % 9),
  drift: -34 + ((index * 19) % 69),
}));

const LIGHTS = Array.from({ length: 18 }, (_, index) => index);

function PineCorner({ side }: { side: "left" | "right" }) {
  return (
    <svg
      className={`${styles.pine} ${styles[side]}`}
      viewBox="0 0 180 180"
      aria-hidden="true"
    >
      <path className={styles.branch} d="M3 7c44 22 75 57 95 103" />
      <g className={styles.needles}>
        <path d="M24 19 9 42M29 22l1 30M43 31 25 57M48 36l4 31M59 48 39 75M64 53l6 32M73 67 52 91M79 71l7 33M88 87l-18 25M92 92l8 31" />
      </g>
      <circle className={styles.berry} cx="42" cy="42" r="6" />
      <circle className={styles.berry} cx="54" cy="52" r="5" />
      <circle className={styles.berry} cx="66" cy="66" r="6" />
      <path
        className={styles.ribbon}
        d="M91 101c24-18 42-13 49 1-13 0-22 7-25 20-9-13-18-17-24-21Zm1 4c-2 22 4 39 17 51 3-16 11-25 25-28-15-7-28-14-42-23Z"
      />
    </svg>
  );
}

export default function ChristmasDecor() {
  return (
    <div className={styles.season} aria-hidden="true">
      <span className={styles.frame} />
      <div className={styles.lights}>
        <span className={styles.cable} />
        {LIGHTS.map((light) => (
          <i key={light} style={{ "--light-index": light } as CSSProperties} />
        ))}
      </div>
      <div className={styles.snow}>
        {SNOWFLAKES.map((flake, index) => (
          <i
            key={index}
            style={
              {
                "--snow-left": `${flake.left}%`,
                "--snow-size": `${flake.size}px`,
                "--snow-delay": `${flake.delay}s`,
                "--snow-duration": `${flake.duration}s`,
                "--snow-drift": `${flake.drift}px`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <span className={styles.glow} />
      <PineCorner side="left" />
      <PineCorner side="right" />
    </div>
  );
}
