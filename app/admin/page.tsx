'use client'

import { useState } from 'react'
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'

export default function AdminLogin() {
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [step, setStep] = useState<'email' | 'otp'>('email')
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const supabase = createClientComponentClient()

  // Step 1: Send 8-digit OTP code to email
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg('')

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: false,
      },
    })

    setLoading(false)

    if (error) {
      setErrorMsg(error.message)
    } else {
      setStep('otp')
    }
  }

  // Step 2: Verify 8-digit OTP code
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (otp.length !== 8) {
      setErrorMsg('Please enter all 8 digits.')
      return
    }

    setLoading(true)
    setErrorMsg('')

    const { error } = await supabase.auth.verifyOtp({
      email,
      token: otp,
      type: 'email',
    })

    setLoading(false)

    if (error) {
      setErrorMsg(error.message)
    } else {
      window.location.href = '/admin'
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 text-white p-4">
      <div className="w-full max-w-md rounded-xl bg-slate-800 p-6 shadow-xl border border-slate-700">
        <h1 className="text-2xl font-bold text-amber-500 mb-4">Admin Portal</h1>

        {errorMsg && (
          <div className="mb-4 rounded bg-red-500/10 border border-red-500 p-3 text-sm text-red-400">
            {errorMsg}
          </div>
        )}

        {step === 'email' ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-400 mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full rounded bg-slate-900 border border-slate-700 p-3 text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded bg-amber-500 p-3 font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              {loading ? 'Sending Code...' : 'Send Verification Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-400 mb-1">
                Enter 8-Digit Code
              </label>
              <input
                type="text"
                maxLength={8}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="12345678"
                className="w-full tracking-[0.3em] text-center font-mono text-2xl rounded bg-slate-900 border border-slate-700 p-3 text-amber-400 focus:outline-none focus:border-amber-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading || otp.length !== 8}
              className="w-full rounded bg-amber-500 p-3 font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify Code & Login'}
            </button>
            <button
              type="button"
              onClick={() => setStep('email')}
              className="w-full text-xs text-slate-400 hover:text-white"
            >
              ← Back to Email
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
