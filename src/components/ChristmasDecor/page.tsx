import type { CSSProperties } from "react";
import styles from "./styles.module.css";

const SNOWFLAKES = Array.from({ length: 10 }, (_, index) => ({
  left: index % 2 ? 97 + (index % 3) * .6 : 1 + (index % 3) * .6,
  size: 3 + (index % 4),
  delay: -((index * 2.7) % 16),
  duration: 14 + (index % 5),
  drift: index % 2 ? 3 : -3,
}));

export default function ChristmasDecor() {
  return (
    <div className={styles.season} aria-hidden="true">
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
    </div>
  );
}
