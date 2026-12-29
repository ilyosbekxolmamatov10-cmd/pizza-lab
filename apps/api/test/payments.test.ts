import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clickSign } from '../src/services/click';
import { order, setup } from './helpers';

let s: Awaited<ReturnType<typeof setup>>;
beforeAll(async () => {
  s = await setup({ CLICK_ENABLED: 'true', CLICK_SERVICE_ID: '11', CLICK_MERCHANT_ID: '22', CLICK_SECRET_KEY: 'sec', PAYME_ENABLED: 'true', PAYME_MERCHANT_ID: 'm1', PAYME_KEY: 'pk' });
});
afterAll(async () => { await s.app.close(); await s.db.close(); });
const place = async (payment_method: string) => (await s.call(1001, 'POST', '/api/orders', order({ payment_method }))).body;
const state = async (id: number) => (await s.call(1001, 'GET', `/api/orders/${id}`)).body;

describe('Click', () => {
  const send = async (over: Record<string, string>, secret = 'sec') => {
    const b: Record<string, string> = { click_trans_id: '900', service_id: '11', amount: '65000.00', error: '0', sign_time: '2026-01-01 10:00:00', ...over };
    b.sign_string = clickSign(b, secret);
    const r = await s.app.inject({ method: 'POST', url: '/api/payments/click', headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: new URLSearchParams(b).toString() });
    return r.json() as any;
  };
  it('imzo, summa, prepare/complete va takror', async () => {
    const o = await place('click'), m = { merchant_trans_id: o.order_number };
    expect(o.payment_url).toContain('my.click.uz');
    expect((await s.call(9001, 'POST', `/api/admin/orders/${o.id}/status`, { to: 'preparing' })).status).toBe(409); // to'lanmagan
    expect((await s.call(9001, 'POST', `/api/admin/orders/${o.id}/payment`, { status: 'paid' })).status).toBe(409); // qo'lda "to'landi" bo'lmaydi
    expect((await send({ ...m, action: '0' }, 'wrong')).error).toBe(-1);
    expect((await send({ ...m, action: '0', amount: '1' })).error).toBe(-2);
    const p = await send({ ...m, action: '0' });
    expect(p.error).toBe(0);
    expect((await state(o.id)).payment_status).toBe('pending');
    const done = { ...m, action: '1', merchant_prepare_id: String(p.merchant_prepare_id) };
    expect((await send({ ...done, merchant_prepare_id: '999' })).error).toBe(-6);
    expect((await send(done)).error).toBe(0);
    expect((await state(o.id)).payment_status).toBe('paid');
    expect((await send(done)).error).toBe(-4);
  });
});

describe('Payme', () => {
  const rpc = async (method: string, params: object, key = 'pk') => (await s.call(null, 'POST', '/api/payments/payme', { jsonrpc: '2.0', id: 1, method, params }, { authorization: `Basic ${Buffer.from(`Paycom:${key}`).toString('base64')}` })).body;
  it('to‘liq sikl va qaytarish', async () => {
    const o = await place('payme'), account = { order_id: o.order_number }, amount = 6_500_000;
    expect(Buffer.from(o.payment_url.split('/').pop(), 'base64').toString()).toContain(`a=${amount}`);
    expect((await rpc('CheckPerformTransaction', { amount, account }, 'bad')).error.code).toBe(-32504);
    expect((await rpc('CheckPerformTransaction', { amount: 1, account })).error.code).toBe(-31001);
    expect((await rpc('CheckPerformTransaction', { amount, account: { order_id: 'x' } })).error.code).toBe(-31050);
    expect((await rpc('CheckPerformTransaction', { amount, account })).result.allow).toBe(true);
    const time = Date.now(), c1 = await rpc('CreateTransaction', { id: 'tx1', time, amount, account });
    expect((await rpc('CreateTransaction', { id: 'tx1', time, amount, account })).result).toEqual(c1.result);
    expect((await rpc('CreateTransaction', { id: 'tx2', time, amount, account })).error.code).toBe(-31052);
    const p1 = await rpc('PerformTransaction', { id: 'tx1' });
    expect(p1.result.state).toBe(2);
    expect((await rpc('PerformTransaction', { id: 'tx1' })).result).toEqual(p1.result);
    expect((await state(o.id)).payment_status).toBe('paid');
    expect((await rpc('GetStatement', { from: time - 1, to: time + 1 })).result.transactions[0].amount).toBe(amount);
    expect((await rpc('CancelTransaction', { id: 'tx1', reason: 5 })).result.state).toBe(-2);
    const after = await state(o.id);
    expect([after.payment_status, after.status]).toEqual(['refunded', 'cancelled']);
    expect((await rpc('CheckTransaction', { id: 'tx1' })).result.reason).toBe(5);
  });
  it('12 soatdan eski tranzaksiya bajarilmaydi', async () => {
    const o = await place('payme');
    await rpc('CreateTransaction', { id: 'old', time: Date.now() - 44_000_000, amount: 6_500_000, account: { order_id: o.order_number } });
    expect((await rpc('PerformTransaction', { id: 'old' })).error.code).toBe(-31008);
    expect((await rpc('CheckTransaction', { id: 'old' })).result.state).toBe(-1);
    expect((await state(o.id)).payment_status).toBe('pending');
  });
});
