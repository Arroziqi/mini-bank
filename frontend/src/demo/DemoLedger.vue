<script setup>
import { computed, ref } from 'vue';
import api from '../api';
import { bank } from './adapter';

const props = defineProps({ transaction: { type: Object, required: true } });

const retry = ref(null);
const entries = computed(() => bank.ledgerFor(props.transaction.id));
const rupiah = (value) => `Rp${value.toLocaleString('en-US')}`;

const ownBalance = async () => {
  const { data } = await api.get('/accounts/my');
  return data.find((a) => a.accountNumber === props.transaction.sourceAccountNumber).balance;
};

const sendAgain = async () => {
  const { idempotencyKey, sourceAccountNumber, targetAccountNumber, amount, description } = props.transaction;
  const before = await ownBalance();
  const { data } = await api.post('/transactions/transfer',
    { sourceAccountNumber, targetAccountNumber, amount, description },
    { headers: { 'Idempotency-Key': idempotencyKey } });
  retry.value = { id: data.id, before, after: await ownBalance() };
};
</script>

<template>
  <section class="card demo-ledger">
    <h3>What the bank recorded</h3>
    <p>One transfer is stored as two matching ledger entries, in the same database transaction.</p>
    <table>
      <thead><tr><th>Entry</th><th>Account</th><th>Amount</th></tr></thead>
      <tbody>
        <tr v-for="e in entries" :key="e.id">
          <td>{{ e.entryType }}</td><td>{{ e.accountNumber }}</td><td>{{ rupiah(e.amount) }}</td>
        </tr>
      </tbody>
    </table>

    <h3>What if the request is sent twice?</h3>
    <p>A retry with the same idempotency key must not move the money again.</p>
    <button type="button" class="btn btn-primary" @click="sendAgain">Send the same request again</button>
    <p v-if="retry" class="result" role="status">
      The API returned the same transaction #{{ retry.id }}.
      Balance before: {{ rupiah(retry.before) }}, after: {{ rupiah(retry.after) }}.
    </p>
  </section>
</template>

<style scoped>
.demo-ledger { max-width: 420px; margin: 1.5rem auto 0; }
h3 { color: var(--accent); margin-bottom: 0.25rem; }
p { color: var(--text-secondary); font-size: 0.9rem; margin-bottom: 1rem; }
table { width: 100%; border-collapse: collapse; text-align: left; margin-bottom: 1.5rem; font-size: 0.9rem; }
th, td { padding: 0.5rem 0.25rem; border-bottom: 1px solid rgba(255, 255, 255, 0.08); word-break: break-all; }
.result { margin: 1rem 0 0; color: var(--success); }
</style>
