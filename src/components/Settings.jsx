import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'

export default function Settings({ onClose }) {
  const { profile, signOut } = useAuth()
  const [username, setUsername] = useState(profile?.username || '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const handleUpdateUsername = async (e) => {
    e.preventDefault()
    if (!username.trim()) {
      setError('Username cannot be empty')
      return
    }

    setLoading(true)
    setError('')
    setSuccess('')

    try {
      const { error } = await supabase
        .from('profiles')
        .update({ username: username.trim() })
        .eq('id', profile.id)

      if (error) throw error

      setSuccess('Username updated successfully!')
      setTimeout(() => {
        window.location.reload() // Refresh to show new username
      }, 1000)
    } catch (err) {
      setError(err.message || 'Failed to update username')
    } finally {
      setLoading(false)
    }
  }

  const handleSignOut = async () => {
    await signOut()
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900">Settings</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Username Section */}
          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Account</h3>
            <form onSubmit={handleUpdateUsername} className="space-y-3">
              <div>
                <label className="block text-sm text-gray-600 mb-1">Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-gray-400 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm text-gray-600 mb-1">Email</label>
                <input
                  type="text"
                  value={profile?.email || ''}
                  disabled
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-sm text-gray-500"
                />
              </div>

              {error && (
                <div className="text-xs text-red-600 bg-red-50 p-2 rounded">
                  {error}
                </div>
              )}

              {success && (
                <div className="text-xs text-green-600 bg-green-50 p-2 rounded">
                  {success}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || username === profile?.username}
                className="w-full py-2 bg-yellow-500 text-white text-sm font-semibold rounded-lg hover:bg-yellow-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? 'Updating...' : 'Update Username'}
              </button>
            </form>
          </div>

          {/* Divider */}
          <div className="border-t border-gray-200"></div>

          {/* Logout Section */}
          <div>
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Actions</h3>
            <button
              onClick={handleSignOut}
              className="w-full py-2 bg-red-500 text-white text-sm font-semibold rounded-lg hover:bg-red-600 transition-colors"
            >
              Log out
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
