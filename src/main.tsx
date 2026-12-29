import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Prevent mouse wheel scrolling from accidentally changing any <input type="number"> value.
document.addEventListener(
  'wheel',
  (event) => {
    const target = event.target;
    if (
      target instanceof HTMLInputElement &&
      target.type === 'number' &&
      document.activeElement === target
    ) {
      target.blur();
    }
  },
  {capture: true, passive: false}
);

createRoot(document.getElementById('root')!).render(<App />);
