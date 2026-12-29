import { LazyMotion, MotionConfig, domAnimation } from 'framer-motion';
import { Component, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Backdrop } from './components/Backdrop';
import { BottomNav, Empty, Toast } from './components/ui';
import { initSound } from './lib/sound';
import Builder from './pages/Builder';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import Favorites from './pages/Favorites';
import Home from './pages/Home';
import News from './pages/News';
import { OrderDetail, OrdersList } from './pages/Orders';
import Profile from './pages/Profile';
import Shared from './pages/Shared';
import { useMenuStore } from './store/menu';
import { useMe } from './store/ui';

let soundReady = false;
function Screens() {
  const { menu, error, load } = useMenuStore(), loc = useLocation();
  useEffect(() => { void load(); void useMe.getState().load(); }, []);
  const musicOn = menu?.store.music_on;
  useEffect(() => { if (musicOn !== undefined && !soundReady) { soundReady = true; initSound(musicOn); } }, [musicOn]);
  const page = /^\/(builder|p)\//.test(loc.pathname) || /^\/orders\/\d+/.test(loc.pathname) ? '' : 'page-in';
  return (
    <>
      <Backdrop />
      {!menu ? <main className="relative z-10 grid h-full place-items-center px-4">{error ? <Empty title="Menyu yuklanmadi" text={error} action={<button className="btn w-full" onClick={load}>Qayta urinish</button>} /> : <p role="status" className="font-display on-photo pulse-dot self-end pb-[26%] text-[17px] font-semibold">Menyu yuklanmoqda…</p>}</main> :
      <main key={loc.pathname} className={`relative z-10 h-full ${page}`}><Routes>
        <Route path="/" element={<Home />} />
        <Route path="/builder/:base" element={<Builder key={loc.pathname + loc.search} />} />
        <Route path="/cart" element={<Cart />} /><Route path="/checkout" element={<Checkout />} />
        <Route path="/orders" element={<OrdersList />} /><Route path="/orders/:id" element={<OrderDetail />} />
        <Route path="/p/:code" element={<Shared />} /><Route path="/favorites" element={<Favorites />} />
        <Route path="/news" element={<News />} /><Route path="/profile" element={<Profile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></main>}
      {menu && ['/', '/cart', '/news', '/profile'].includes(loc.pathname) && <BottomNav />}
      <Toast />
    </>
  );
}
/** Kutilmagan xatoda bo'sh ekran o'rniga chiqish yo'li; savat localStorage'da saqlanib qoladi. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <Empty title="Nimadir xato ketdi" text="Savatingiz saqlangan. Bosh sahifadan davom eting." action={<button className="btn w-full" onClick={() => location.assign('/')}>Bosh sahifa</button>} /> : this.props.children;
  }
}

export default function App() {
  return <LazyMotion features={domAnimation}><MotionConfig reducedMotion="user"><Guard><BrowserRouter><Screens /></BrowserRouter></Guard></MotionConfig></LazyMotion>;
}
