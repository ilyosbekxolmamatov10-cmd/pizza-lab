import { isLite } from './perf';

/** Pizza suratini savat belgisiga uchiradi. React'dan tashqarida, shuning uchun sahifa almashganda ham uzilmaydi. */
export function flyToCart(src: string, from: DOMRect) {
  if (isLite()) return;
  const im = new Image();
  im.src = src; im.alt = '';
  im.style.cssText = `position:fixed;left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.width}px;z-index:70;pointer-events:none;will-change:transform`;
  document.body.append(im);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const cart = document.querySelector('[data-cart]'), to = cart?.getBoundingClientRect();
    if (!cart || !to) return im.remove();
    const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height / 2 - from.top - from.width / 2, k = 18 / from.width;
    im.animate([
      { transform: 'none', opacity: 1, easing: 'cubic-bezier(.3,0,.5,1)' },
      { transform: `translate(${dx * 0.35}px,${Math.min(dy * 0.2, 0) - 46}px) rotate(70deg) scale(.62)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(.5,0,.75,.6)' },
      { transform: `translate(${dx}px,${dy}px) rotate(260deg) scale(${k})`, opacity: 0.85 },
    ], { duration: 640 }).onfinish = () => {
      im.remove();
      cart.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.38)' }, { transform: 'scale(.92)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
    };
  }));
}
