import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import Transfer from '../Transfer.vue';
import api from '../../api';

vi.mock('../../api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe('Transfer.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    api.get.mockImplementation(async (url) => ({
      data: url === '/accounts/my'
        ? [{ id: 1, accountNumber: 'ACC-1', balance: 1000, status: 'ACTIVE' }]
        : { accountNumber: 'ACC-2', holderName: 'user2' },
    }));
  });

  it('reuses the idempotency key when a failed transfer is confirmed again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    api.post.mockRejectedValue(new Error('timeout'));
    const wrapper = mount(Transfer);
    await flushPromises();
    await wrapper.find('input[type="text"]').setValue('ACC-2');
    await wrapper.find('input[type="number"]').setValue(100);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    const confirm = wrapper.find('.confirm-actions .btn-primary');
    await confirm.trigger('click');
    await flushPromises();
    await confirm.trigger('click');
    await flushPromises();

    const keys = api.post.mock.calls.map(([, , config]) => config.headers['Idempotency-Key']);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });
});
