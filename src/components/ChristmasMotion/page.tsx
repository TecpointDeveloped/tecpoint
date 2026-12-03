import styles from "./styles.module.css";

export default function ChristmasMotion() {
  return (
    <div className={styles.scene} aria-hidden="true">
      <div className={styles.santaRoute}>
        <span className={styles.speedLine} />
        <span className={styles.sack}>🎁</span>
        <span className={styles.santa}>🎅🏻</span>
        <span className={styles.sleigh}>🛷</span>
      </div>
    </div>
  );
}
