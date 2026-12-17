import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createChitSchema } from '@chitmanager/shared';
import { apiFetch } from '../api/client.js';
import { Layout } from '../components/Layout.jsx';

export function CreateChitPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDayOfMonth, setDueDayOfMonth] = useState(5);
  const [error, setError] = useState('');

  const createMutation = useMutation({
    mutationFn: (payload) => apiFetch('/api/chits', { method: 'POST', body: payload }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['chits'] });
      navigate(`/chits/${data.chit.id}`);
    },
    onError: (err) => setError(err.message),
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    const parsed = createChitSchema.safeParse({
      name,
      description,
      startDate,
      dueDayOfMonth: Number(dueDayOfMonth),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Invalid input');
      return;
    }
    createMutation.mutate(parsed.data);
  };

  return (
    <Layout>
      <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Create New Chit</h1>
        <p className="mt-1 text-sm text-slate-600">
          20 seats · 20 months · Seat #1 is automatically assigned to you as Manager.
        </p>

        {error && (
          <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="chit-name" className="block text-sm font-medium text-slate-700">
              Chit Name
            </label>
            <input
              id="chit-name"
              type="text"
              placeholder="e.g. Diwali 2026 Chit"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              required
            />
          </div>

          <div>
            <label htmlFor="chit-desc" className="block text-sm font-medium text-slate-700">
              Description (optional)
            </label>
            <textarea
              id="chit-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="start-date" className="block text-sm font-medium text-slate-700">
                Start Date
              </label>
              <input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="due-day" className="block text-sm font-medium text-slate-700">
                Due Day (1–28)
              </label>
              <input
                id="due-day"
                type="number"
                min={1}
                max={28}
                value={dueDayOfMonth}
                onChange={(e) => setDueDayOfMonth(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {createMutation.isPending ? 'Creating...' : 'Create Chit'}
          </button>
        </form>
      </div>
    </Layout>
  );
}
