import { createRoot } from 'react-dom/client';
import BreakPage from './BreakPage';
import { loadGoogleSans } from '../utilities/loadFontCss';
import '../App.css';
import './lookaway.scss';

// The new tab's face: a frame on a website has none of its own.
loadGoogleSans();

createRoot(document.getElementById('lookaway-root')).render(<BreakPage />);
