import type { ReactElement } from 'react';
import wordmark from './assets/wordmark.webp';
import styles from './App.module.css';

export function App(): ReactElement {
  return (
    <div className={styles.app}>
      <img className={styles.wordmark} src={wordmark} alt="ColinTV" width={720} height={236} />
    </div>
  );
}
