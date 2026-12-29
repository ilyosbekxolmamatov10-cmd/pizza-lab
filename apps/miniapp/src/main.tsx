import '@fontsource-variable/onest';
import '@fontsource-variable/unbounded';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { initTelegram, tg } from './lib/telegram';

// Bu faylda komponent yo'q: kod o'zgarganda sahifa to'liq yangilanadi, ildiz ikki marta yaratilmaydi
initTelegram();
// Do'st yuborgan havola: t.me/bot/app?startapp=p_<kod>
const shared = /^p_([A-Za-z0-9]{10})$/.exec(tg?.initDataUnsafe.start_param ?? '');
if (shared && location.pathname === '/') history.replaceState(null, '', `/p/${shared[1]}`);
createRoot(document.getElementById('root')!).render(<App />);
