import '../profiles/boot'; // must be first
import ReactDOM from 'react-dom/client';
import BlockedPage from './BlockedPage';
import './blocked.scss';

const root = ReactDOM.createRoot(document.getElementById('blocked-root'));
root.render(<BlockedPage />);
