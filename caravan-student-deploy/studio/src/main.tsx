import { createRoot } from 'react-dom/client';
import '@copilotkit/react-core/v2/styles.css';
import './styles.css';
import { App } from './App';

createRoot(document.getElementById('studio')!).render(<App />);
