import { useState, useEffect } from 'react'
import { setLocal } from '../../src/storage/local'
import type { UserProfile, UserIntent, Persona } from '../../src/storage/schema'

type OnboardingStep = 'welcome' | 'intent' | 'connect' | 'profile' | 'syncing'

const PERSONA_LABELS: Record<Persona, string> = {
  sde_junior: 'Junior Engineer',
  sde_senior: 'Senior Engineer',
  founder: 'Founder / CEO',
  executive: 'Executive',
  pm: 'Product Manager',
  investor: 'Investor / VC',
  other: 'Professional',
}

const ALL_PERSONAS: Persona[] = [
  'sde_junior',
  'sde_senior',
  'founder',
  'executive',
  'pm',
  'investor',
  'other',
]

const STEPS: OnboardingStep[] = ['welcome', 'intent', 'connect', 'profile', 'syncing']

function ProgressDots({ current }: { current: OnboardingStep }) {
  const idx = STEPS.indexOf(current)
  return (
    <div className="flex gap-2 justify-center mb-8">
      {STEPS.map((s, i) => (
        <div
          key={s}
          className={`w-2.5 h-2.5 rounded-full transition-colors ${
            i === idx ? 'bg-[#0a66c2]' : i < idx ? 'bg-[#0a66c2]/40' : 'bg-gray-200'
          }`}
        />
      ))}
    </div>
  )
}

function WelcomeStep({ onNext }: { onNext: () => void }) {
  return (
    <div className="text-center">
      <h1 className="text-3xl font-bold text-gray-900 mb-3">LinkedIn Triage</h1>
      <p className="text-gray-500 mb-8 leading-relaxed">
        Stop burying high-value connections. Rank your pending invites by what matters to you.
      </p>
      <button
        onClick={onNext}
        className="bg-[#0a66c2] text-white rounded-lg px-6 py-3 hover:bg-[#004182] font-medium transition-colors"
      >
        Get Started →
      </button>
    </div>
  )
}

function IntentStep({ onSelect }: { onSelect: (intent: UserIntent) => void }) {
  const options: { label: string; value: UserIntent }[] = [
    { label: 'New job opportunities', value: 'job_opportunities' },
    { label: 'Meeting investors / fundraising', value: 'fundraising' },
    { label: 'Finding customers / partnerships', value: 'finding_customers' },
    { label: 'Growing my professional network', value: 'growing_network' },
  ]
  const [selected, setSelected] = useState<UserIntent | null>(null)

  function handleChange(value: UserIntent) {
    setSelected(value)
    onSelect(value)
  }

  return (
    <div>
      <h2 className="text-xl font-semibold text-gray-900 mb-6">
        What are you most open to right now?
      </h2>
      <div className="space-y-3">
        {options.map((opt) => (
          <label
            key={opt.value}
            className="flex items-center gap-3 p-3 rounded-lg border border-gray-200 cursor-pointer hover:border-[#0a66c2] transition-colors"
          >
            <input
              type="radio"
              name="intent"
              value={opt.value}
              checked={selected === opt.value}
              onChange={() => handleChange(opt.value)}
              className="accent-[#0a66c2]"
            />
            <span className="text-gray-700">{opt.label}</span>
          </label>
        ))}
      </div>
    </div>
  )
}

function ConnectStep({ onConnected }: { onConnected: () => void }) {
  useEffect(() => {
    // Check if already connected
    browser.runtime.sendMessage({ type: 'CHECK_LINKEDIN_AUTH' }, (response) => {
      if (response?.connected) {
        onConnected()
      }
    })

    // Listen for LINKEDIN_CONNECTED broadcast
    const handleMessage = (message: { type: string }) => {
      if (message.type === 'LINKEDIN_CONNECTED') {
        onConnected()
      }
    }
    browser.runtime.onMessage.addListener(handleMessage)
    return () => browser.runtime.onMessage.removeListener(handleMessage)
  }, [onConnected])

  function openLinkedIn() {
    window.open('https://www.linkedin.com', '_blank')
  }

  return (
    <div className="text-center">
      <h2 className="text-xl font-semibold text-gray-900 mb-3">Connect your LinkedIn</h2>
      <p className="text-gray-500 mb-8">
        Sign in to LinkedIn so we can fetch your pending invitations.
      </p>
      <button
        onClick={openLinkedIn}
        className="bg-[#0a66c2] text-white rounded-lg px-6 py-3 hover:bg-[#004182] font-medium transition-colors mb-6"
      >
        Connect your LinkedIn →
      </button>
      <div className="flex items-center justify-center gap-2 text-gray-400 text-sm">
        <svg
          className="animate-spin h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v8H4z"
          />
        </svg>
        <span>Waiting for LinkedIn connection...</span>
      </div>
    </div>
  )
}

function ProfileStep({
  userProfile,
  onConfirm,
}: {
  userProfile: UserProfile
  onConfirm: (profile: UserProfile) => void
}) {
  const [persona, setPersona] = useState<Persona>(userProfile.inferredPersona)

  function handleConfirm() {
    onConfirm({ ...userProfile, inferredPersona: persona })
  }

  return (
    <div>
      <h2 className="text-xl font-semibold text-gray-900 mb-6">Does this look right?</h2>
      <div className="bg-gray-50 rounded-xl p-4 mb-6 space-y-2">
        <p className="font-semibold text-gray-900">{userProfile.name || 'LinkedIn User'}</p>
        {userProfile.headline && (
          <p className="text-gray-600 text-sm">{userProfile.headline}</p>
        )}
        {userProfile.company && (
          <p className="text-gray-500 text-sm">{userProfile.company}</p>
        )}
      </div>
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">Your role</label>
        <select
          value={persona}
          onChange={(e) => setPersona(e.target.value as Persona)}
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-gray-700 focus:outline-none focus:border-[#0a66c2]"
        >
          {ALL_PERSONAS.map((p) => (
            <option key={p} value={p}>
              {PERSONA_LABELS[p]}
            </option>
          ))}
        </select>
      </div>
      <button
        onClick={handleConfirm}
        className="w-full bg-[#0a66c2] text-white rounded-lg px-6 py-3 hover:bg-[#004182] font-medium transition-colors"
      >
        Looks right! →
      </button>
    </div>
  )
}

function SyncingStep() {
  const [done, setDone] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setDone(true), 3000)
    return () => clearTimeout(timer)
  }, [])

  if (done) {
    return (
      <div className="text-center">
        <p className="text-gray-900 font-medium mb-2">You're all set!</p>
        <p className="text-gray-500 mb-8">
          Open the extension popup to see your ranked invites.
        </p>
        <button
          onClick={() => window.close()}
          className="bg-[#0a66c2] text-white rounded-lg px-6 py-3 hover:bg-[#004182] font-medium transition-colors"
        >
          Done
        </button>
      </div>
    )
  }

  return (
    <div className="text-center">
      <div className="flex items-center justify-center gap-2 text-gray-500">
        <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v8H4z"
          />
        </svg>
        <span>Setting up your ranked view...</span>
      </div>
    </div>
  )
}

export default function App() {
  const [step, setStep] = useState<OnboardingStep>('welcome')
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null)

  async function fetchProfile() {
    try {
      const response = await browser.runtime.sendMessage({ type: 'FETCH_PROFILE' })
      if (response?.profile) {
        setUserProfile(response.profile)
        await setLocal({ userProfile: response.profile })
        setStep('profile')
      } else {
        throw new Error('no profile')
      }
    } catch {
      const fallback: UserProfile = {
        name: 'LinkedIn User',
        headline: '',
        industry: '',
        company: '',
        publicIdentifier: '',
        inferredPersona: 'other',
        profilePictureUrl: '',
      }
      setUserProfile(fallback)
      await setLocal({ userProfile: fallback })
      setStep('profile')
    }
  }

  async function handleIntentSelect(intent: UserIntent) {
    await setLocal({ userIntent: intent })
    setStep('connect')
  }

  function handleConnected() {
    fetchProfile()
  }

  async function handleProfileConfirm(profile: UserProfile) {
    await setLocal({ userProfile: profile, onboardingComplete: true })
    setStep('syncing')
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-start justify-center pt-16 px-4">
      <div className="max-w-md w-full mx-auto mt-8 p-8 bg-white rounded-2xl shadow-lg">
        <ProgressDots current={step} />

        {step === 'welcome' && (
          <WelcomeStep onNext={() => setStep('intent')} />
        )}
        {step === 'intent' && (
          <IntentStep onSelect={handleIntentSelect} />
        )}
        {step === 'connect' && (
          <ConnectStep onConnected={handleConnected} />
        )}
        {step === 'profile' && userProfile && (
          <ProfileStep userProfile={userProfile} onConfirm={handleProfileConfirm} />
        )}
        {step === 'syncing' && (
          <SyncingStep />
        )}
      </div>
    </div>
  )
}
