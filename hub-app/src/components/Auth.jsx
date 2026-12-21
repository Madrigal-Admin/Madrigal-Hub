import { useState } from 'react'
import { supabase } from '../supabaseClient'
import SiteHeader from './SiteHeader'
import SiteFooter from './SiteFooter'

// Conectarea în Hub. Conturile nu se mai creează de aici: fiecare angajat primește de la administrator
// un link personal de activare (Admin › Angajați), în care își alege parola. Vezi Activare.jsx.
export default function Auth() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setLoading(false)
    if (error) setError('Email sau parolă greșită.')
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <SiteHeader title="Hub Madrigal" subtitle="Autentificare pentru toate tool-urile Madrigal" />

      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h2 className="text-xl font-semibold text-slate-800">Conectare</h2>
            <p className="text-sm text-slate-500 mb-5">Cu emailul de serviciu și parola ta.</p>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-sm text-slate-600 mb-1">Email</label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="username"
                  placeholder="nume@madrigal.ro"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
              <div>
                <label htmlFor="login-parola" className="block text-sm text-slate-600 mb-1">Parolă</label>
                <input
                  id="login-parola"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>

              {error && <p className="text-sm text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] bg-accent hover:bg-accent-hover text-white text-base font-medium rounded-lg transition disabled:opacity-50"
              >
                {loading ? 'Se conectează...' : 'Conectare'}
              </button>
            </form>

            <div className="mt-5 border-t border-slate-100 pt-4 space-y-2.5 text-sm text-slate-500">
              <p><span className="font-medium text-slate-800">Prima dată în Hub?</span> Deschide linkul de activare (sau scanează codul QR) primit de la administrator.</p>
              <p><span className="font-medium text-slate-800">Ai uitat parola?</span> Cere-i administratorului un link pentru parolă nouă.</p>
            </div>
          </div>
        </div>
      </div>

      <SiteFooter />
    </div>
  )
}
