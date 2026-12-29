<script setup>
defineEmits(['pick']);

const people = [
  { username: 'user1', password: 'user123', label: 'Customer 1' },
  { username: 'user2', password: 'user123', label: 'Customer 2' },
  { username: 'admin', password: 'admin123', label: 'Admin' },
];
</script>

<template>
  <div class="demo-logins">
    <p>Sign in with one click:</p>
    <div>
      <button v-for="p in people" :key="p.username" type="button" @click="$emit('pick', p.username, p.password)">
        {{ p.label }}
      </button>
    </div>
    <small>Nothing leaves your browser. Do not type a real password.</small>
  </div>
</template>

<style scoped>
.demo-logins { margin-bottom: 1.5rem; color: var(--text-secondary); font-size: 0.9rem; }
.demo-logins div { display: flex; gap: 0.5rem; margin: 0.5rem 0; }
.demo-logins button {
  flex: 1;
  padding: 0.6rem 0.25rem;
  background: var(--secondary);
  border: 1px solid var(--accent);
  border-radius: 8px;
  color: var(--accent);
  font-weight: 600;
  cursor: pointer;
}
</style>
