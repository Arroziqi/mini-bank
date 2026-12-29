<script setup>
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { bank } from './adapter';

const auth = useAuthStore();
const router = useRouter();

const reset = () => {
  bank.reset();
  auth.logout();
  router.push('/login');
};
</script>

<template>
  <aside class="demo-banner">
    <p>
      <strong>Live demo.</strong> This is the real Vue frontend. GitHub Pages cannot run Java, so the
      Spring Boot API is simulated in your browser with the same rules.
      <a href="https://github.com/Arroziqi/mini-bank" target="_blank" rel="noopener">See the Java code</a>
    </p>
    <button type="button" @click="reset">Reset demo</button>
  </aside>
</template>

<style scoped>
.demo-banner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem 1.5rem;
  padding: 0.6rem 5%;
  background: var(--secondary);
  font-size: 0.85rem;
}
.demo-banner p { flex: 1 1 280px; }
.demo-banner a { color: var(--accent); }
.demo-banner button {
  background: transparent;
  border: 1px solid var(--text-secondary);
  color: var(--text-primary);
  padding: 0.3rem 0.8rem;
  border-radius: 6px;
  cursor: pointer;
}
</style>
