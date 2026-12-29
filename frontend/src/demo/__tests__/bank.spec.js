import { beforeEach, describe, expect, it } from 'vitest';
import { createBank } from '../bank';

describe('demo bank', () => {
  let bank;
  let user1;

  const call = (method, path, extra = {}) => bank.request({ method, path, ...extra });
  const tokenOf = (username, password = 'user123') => call('post', '/auth/login', { body: { username, password } }).token;
  const balance = (token) => call('get', '/accounts/my', { token })[0].balance;
  const send = (amount, extra = {}) => call('post', '/transactions/transfer', {
    token: user1,
    body: { sourceAccountNumber: 'ACC-123456', targetAccountNumber: 'ACC-789012', amount },
    ...extra,
  });

  beforeEach(() => {
    sessionStorage.clear();
    bank = createBank(sessionStorage);
    user1 = tokenOf('user1');
  });

  it('moves money and records a matching debit and credit', () => {
    const user2 = tokenOf('user2');
    const [before1, before2] = [balance(user1), balance(user2)];
    const tx = send(0.1);

    expect(balance(user1)).toBe(before1 - 0.1);
    expect(balance(user2)).toBe(before2 + 0.1);
    expect(bank.ledgerFor(tx.id).map((e) => [e.entryType, e.accountNumber, e.amount])).toEqual([
      ['DEBIT', 'ACC-123456', 0.1],
      ['CREDIT', 'ACC-789012', 0.1],
    ]);
  });

  it('returns the first transaction when a key is sent again', () => {
    const before = balance(user1);
    const first = send(1000, { idempotencyKey: 'k' });
    expect(send(1000, { idempotencyKey: 'k' })).toEqual(first);
    expect(balance(user1)).toBe(before - 1000);
  });

  it('keeps balances equal to the ledger', () => {
    const history = call('get', '/transactions/history/ACC-123456', { token: user1 }).content;
    const fromLedger = history.flatMap((t) => bank.ledgerFor(t.id))
      .filter((e) => e.accountNumber === 'ACC-123456')
      .reduce((sum, e) => sum + (e.entryType === 'CREDIT' ? e.amount : -e.amount), 0);
    expect(balance(user1)).toBe(fromLedger);
  });

  it.each([
    ['more than the balance', () => send(1e12), 400],
    ['a zero amount', () => send(0), 400],
    ['an unknown target', () => send(1, { body: { sourceAccountNumber: 'ACC-123456', targetAccountNumber: 'X', amount: 1 } }), 404],
    ['someone else\'s account', () => send(1, { token: tokenOf('user2') }), 403],
    ['a missing token', () => send(1, { token: undefined }), 401],
    ['a customer on the admin API', () => call('get', '/admin/users', { token: user1 }), 403],
  ])('rejects %s and changes nothing', (_, attempt, status) => {
    const before = balance(user1);
    expect(attempt).toThrow(expect.objectContaining({ status }));
    expect(balance(user1)).toBe(before);
  });

  it('never returns passwords or another holder\'s balance', () => {
    const users = call('get', '/admin/users', { token: tokenOf('admin', 'admin123') });
    expect(JSON.stringify(users)).not.toContain('123');
    expect(call('get', '/accounts/lookup/ACC-789012', { token: user1 })).not.toHaveProperty('balance');
  });

  it('survives a reload and can be reset', () => {
    const before = balance(user1);
    send(1000);
    bank = createBank(sessionStorage);
    expect(balance(user1)).toBe(before - 1000);
    bank.reset();
    expect(balance(user1)).toBe(before);
  });
});
