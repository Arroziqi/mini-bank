/**
 * Browser stand-in for the Spring Boot API, used only by the public demo.
 * It follows the rules and the order of checks in TransactionService, AccountAccessPolicy and
 * GlobalExceptionHandler. It says nothing about how the Java code behaves under concurrency:
 * JavaScript runs one request at a time, so there are no locks here.
 * Amounts are kept in cents to avoid floating-point drift.
 */
const STORAGE_KEY = 'minibank-demo';
const PAGE_SIZE = 20;

export class ApiError extends Error {
  constructor(status, error, message) {
    super(message);
    this.status = status;
    this.body = { timestamp: new Date().toISOString(), status, error, message };
  }
}

const notFound = (message) => new ApiError(404, 'NOT_FOUND', message);
const invalid = (message) => new ApiError(400, 'VALIDATION_ERROR', message);
const forbidden = (message) => new ApiError(403, 'UNAUTHORIZED', message);

export function createBank(storage) {
  let db = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');

  function seed() {
    db = { users: [], accounts: [], transactions: [], ledger: [], logs: [] };
    addUser('admin', 'admin123', 'admin@bank.com', 'ADMIN');
    const user1 = addUser('user1', 'user123', 'user1@bank.com', 'CUSTOMER');
    const user2 = addUser('user2', 'user123', 'user2@bank.com', 'CUSTOMER');
    addAccount(user1, 'ACC-123456');
    addAccount(user2, 'ACC-789012');
    // Opening history goes through the same code as the visitor's own transactions.
    deposit(user1, { sourceAccountNumber: 'ACC-123456', amount: 5_000_000 });
    deposit(user2, { sourceAccountNumber: 'ACC-789012', amount: 2_500_000 });
    transfer(user1, { sourceAccountNumber: 'ACC-123456', targetAccountNumber: 'ACC-789012', amount: 750_000, description: 'Rent, December' });
    transfer(user2, { sourceAccountNumber: 'ACC-789012', targetAccountNumber: 'ACC-123456', amount: 125_000, description: 'Dinner' });
    withdraw(user1, { sourceAccountNumber: 'ACC-123456', amount: 300_000 });
    save();
  }

  function save() {
    storage?.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function addUser(username, password, email, role) {
    const user = { id: db.users.length + 1, username, password, email, role };
    db.users.push(user);
    return user;
  }

  function addAccount(user, accountNumber) {
    db.accounts.push({ id: db.accounts.length + 1, accountNumber, cents: 0, status: 'ACTIVE', userId: user.id });
  }

  function log(action, details, user) {
    db.logs.push({ id: db.logs.length + 1, action, details, userId: user.id, createdAt: new Date().toISOString() });
  }

  const findAccount = (number) => db.accounts.find((a) => a.accountNumber === number);
  const publicUser = ({ id, username, email, role }) => ({ id, username, email, role });

  function requireOwner(user, account) {
    if (account.userId !== user.id) {
      throw forbidden('You do not have access to this account');
    }
  }

  function requireAdmin(user) {
    if (user.role !== 'ADMIN') {
      throw new ApiError(403, 'ACCESS_DENIED', 'Access denied');
    }
  }

  function validCents(request) {
    if (!request.sourceAccountNumber) {
      throw invalid('sourceAccountNumber: Source account number is required');
    }
    const amount = Number(request.amount);
    if (!Number.isFinite(amount) || amount < 0.01) {
      throw invalid('amount: Amount must be greater than 0');
    }
    return Math.round(amount * 100);
  }

  function record(type, { source, target, cents, key, description }) {
    const tx = {
      id: db.transactions.length + 1,
      idempotencyKey: key ?? crypto.randomUUID(),
      sourceAccountNumber: source?.accountNumber ?? null,
      targetAccountNumber: target?.accountNumber ?? null,
      amount: cents / 100,
      type,
      status: 'COMPLETED',
      description: description ?? null,
      createdAt: new Date().toISOString(),
    };
    db.transactions.push(tx);
    for (const [entryType, account] of [['DEBIT', source], ['CREDIT', target]]) {
      if (account) {
        db.ledger.push({ id: db.ledger.length + 1, transactionId: tx.id, accountNumber: account.accountNumber, entryType, amount: tx.amount });
      }
    }
    return tx;
  }

  function deposit(user, request) {
    const cents = validCents(request);
    const target = findAccount(request.sourceAccountNumber);
    if (!target) throw notFound('Account not found');
    requireOwner(user, target);
    target.cents += cents;
    log('DEPOSIT', `Deposited ${request.amount} to ${target.accountNumber}`, user);
    return record('DEPOSIT', { target, cents });
  }

  function withdraw(user, request) {
    const cents = validCents(request);
    const source = findAccount(request.sourceAccountNumber);
    if (!source) throw notFound('Account not found');
    requireOwner(user, source);
    requireFunds(source, cents);
    source.cents -= cents;
    log('WITHDRAWAL', `Withdrew ${request.amount} from ${source.accountNumber}`, user);
    return record('WITHDRAWAL', { source, cents });
  }

  function transfer(user, request, key) {
    const cents = validCents(request);
    const earlier = key && db.transactions.find((t) => t.idempotencyKey === key);
    if (earlier) {
      requireOwner(user, findAccount(earlier.sourceAccountNumber));
      return earlier;
    }
    for (const number of [request.sourceAccountNumber, request.targetAccountNumber].sort()) {
      if (!findAccount(number)) throw notFound(`Account not found: ${number}`);
    }
    const source = findAccount(request.sourceAccountNumber);
    const target = findAccount(request.targetAccountNumber);
    requireOwner(user, source);
    requireFunds(source, cents);
    source.cents -= cents;
    target.cents += cents;
    log('TRANSFER', `Transferred ${request.amount} from ${source.accountNumber} to ${target.accountNumber}`, user);
    return record('TRANSFER', { source, target, cents, key, description: request.description });
  }

  function requireFunds(account, cents) {
    if (account.cents < cents) {
      throw new ApiError(400, 'INSUFFICIENT_BALANCE', 'Insufficient balance');
    }
  }

  function login({ username, password }) {
    const user = db.users.find((u) => u.username === username && u.password === password);
    if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid username or password');
    return { token: `demo-${user.id}`, username: user.username, role: user.role };
  }

  function register({ username = '', password = '', email = '' }) {
    if (username.trim().length < 3 || username.length > 50) throw invalid('username: Username must be 3-50 characters');
    if (password.length < 6) throw invalid('password: Password must be at least 6 characters');
    if (db.users.some((u) => u.username === username)) {
      throw new ApiError(409, 'DUPLICATE_RESOURCE', 'Username is already taken!');
    }
    const user = addUser(username, password, email, 'CUSTOMER');
    const accountNumber = crypto.randomUUID();
    addAccount(user, accountNumber);
    log('ACCOUNT_CREATED', `New account created: ${accountNumber}`, user);
    return 'User registered successfully!';
  }

  function page(items, params = {}) {
    const size = Number(params.size ?? PAGE_SIZE);
    const number = Number(params.page ?? 0);
    const sorted = params.sort === 'id,desc' ? [...items].reverse() : items;
    return { content: sorted.slice(number * size, (number + 1) * size), totalElements: items.length, size, number };
  }

  function handle({ method, path, body = {}, token, idempotencyKey, params }) {
    const route = `${method.toUpperCase()} ${path}`;
    if (route === 'POST /auth/login') return login(body);
    if (route === 'POST /auth/register') return register(body);

    const user = db.users.find((u) => `demo-${u.id}` === token);
    if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Invalid username or password');

    switch (route) {
      case 'GET /accounts/my':
        return db.accounts.filter((a) => a.userId === user.id)
          .map(({ id, accountNumber, cents, status }) => ({ id, accountNumber, balance: cents / 100, status }));
      case 'POST /transactions/deposit':
        return deposit(user, body);
      case 'POST /transactions/withdraw':
        return withdraw(user, body);
      case 'POST /transactions/transfer':
        return transfer(user, body, idempotencyKey);
      case 'GET /admin/users':
        requireAdmin(user);
        return page(db.users.map(publicUser), params);
      case 'GET /admin/audit-logs':
        requireAdmin(user);
        return page(db.logs.map(({ userId, ...entry }) => ({ ...entry, user: publicUser(db.users[userId - 1]) })), params);
    }

    const [, resource, value] = path.match(/^\/(accounts\/lookup|transactions\/history)\/(.+)$/) ?? [];
    const account = findAccount(decodeURIComponent(value ?? ''));
    if (!resource || !account) throw notFound('Account not found');
    if (resource === 'accounts/lookup') {
      return { id: account.id, accountNumber: account.accountNumber, holderName: db.users[account.userId - 1].username, status: account.status };
    }
    if (user.role !== 'ADMIN') requireOwner(user, account);
    return page(db.transactions.filter((t) => [t.sourceAccountNumber, t.targetAccountNumber].includes(account.accountNumber)), params);
  }

  if (!db) seed();

  return {
    /** A failed request changes nothing, like a rolled-back transaction. */
    request(request) {
      const result = structuredClone(handle(request));
      save();
      return result;
    },
    ledgerFor: (transactionId) => db.ledger.filter((entry) => entry.transactionId === transactionId),
    reset: seed,
  };
}
