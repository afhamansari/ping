import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'

export default function UserList({ onSelectConversation, selectedConversationId }) {
  const { profile } = useAuth()
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [conversations, setConversations] = useState([])
  const [loading, setLoading] = useState(true)
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    if (profile) {
      fetchConversations()
    }
  }, [profile])

  useEffect(() => {
    if (searchQuery.trim()) {
      searchUsers()
    } else {
      setSearchResults([])
    }
  }, [searchQuery])

  const fetchConversations = async () => {
    try {
      const { data, error } = await supabase
        .from('conversation_participants')
        .select(`
          conversation_id,
          conversations (
            id,
            created_at,
            conversation_participants (
              user_id,
              profiles (
                id,
                username,
                email
              )
            )
          )
        `)
        .eq('user_id', profile.id)

      if (error) throw error

      const processedConversations = data?.map(item => {
        const otherParticipant = item.conversations.conversation_participants.find(
          p => p.user_id !== profile.id
        )
        return {
          id: item.conversations.id,
          otherUser: otherParticipant?.profiles,
          created_at: item.conversations.created_at
        }
      }) || []

      setConversations(processedConversations)
    } catch (error) {
      console.error('Error fetching conversations:', error)
    } finally {
      setLoading(false)
    }
  }

  const searchUsers = async () => {
    setSearching(true)
    try {
      const query = searchQuery.trim().toLowerCase()
      
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .neq('id', profile.id)
        .or(`username.ilike.%${query}%,email.ilike.%${query}%`)
        .order('username')
        .limit(10)

      if (error) throw error
      setSearchResults(data || [])
    } catch (error) {
      console.error('Error searching users:', error)
      setSearchResults([])
    } finally {
      setSearching(false)
    }
  }

  const startConversation = async (otherUserId) => {
    try {
      const existingConv = conversations.find(c => c.otherUser?.id === otherUserId)
      if (existingConv) {
        onSelectConversation(existingConv.id, existingConv.otherUser)
        setSearchQuery('') // Clear search after selecting
        return
      }

      const { data: newConv, error: convError } = await supabase
        .from('conversations')
        .insert({})
        .select()
        .single()

      if (convError) throw convError

      const { error: partError } = await supabase
        .from('conversation_participants')
        .insert([
          { conversation_id: newConv.id, user_id: profile.id },
          { conversation_id: newConv.id, user_id: otherUserId }
        ])

      if (partError) throw partError

      const otherUser = searchResults.find(u => u.id === otherUserId)
      await fetchConversations()
      onSelectConversation(newConv.id, otherUser)
      setSearchQuery('') // Clear search after starting conversation
      
    } catch (error) {
      console.error('Error starting conversation:', error)
    }
  }

  const getInitials = (name) => {
    if (!name) return '?'
    return name.charAt(0).toUpperCase()
  }

  const getAvatarColor = (id) => {
    const colors = [
      'bg-gradient-to-br from-purple-400 to-pink-500',
      'bg-gradient-to-br from-blue-400 to-cyan-500',
      'bg-gradient-to-br from-green-400 to-emerald-500',
      'bg-gradient-to-br from-orange-400 to-red-500',
      'bg-gradient-to-br from-yellow-400 to-orange-500',
      'bg-gradient-to-br from-pink-400 to-rose-500',
    ]
    const index = (id?.charCodeAt(0) || 0) % colors.length
    return colors[index]
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-6 h-6 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin"></div>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-200">
        <h2 className="text-2xl font-bold mb-3">{profile?.username || 'Messages'}</h2>
        
        {/* Search Bar */}
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search users..."
            className="w-full px-4 py-2 pl-10 bg-gray-100 border-none rounded-full focus:outline-none focus:ring-2 focus:ring-yellow-500 text-sm"
          />
          <svg 
            className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400"
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {/* Show search results when searching */}
        {searchQuery.trim() ? (
          <div>
            <div className="px-6 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wide">
              Search Results
            </div>
            {searching ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-6 h-6 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin"></div>
              </div>
            ) : searchResults.length === 0 ? (
              <div className="px-6 py-8 text-center text-gray-500 text-sm">
                No users found
              </div>
            ) : (
              searchResults.map((user) => (
                <button
                  key={user.id}
                  onClick={() => startConversation(user.id)}
                  className="w-full px-6 py-3 flex items-center gap-4 hover:bg-gray-50 transition-colors"
                >
                  {/* Avatar */}
                  <div className={`flex-shrink-0 w-14 h-14 rounded-full ${getAvatarColor(user.id)} flex items-center justify-center text-white font-semibold text-lg`}>
                    {getInitials(user.username || user.email)}
                  </div>
                  
                  {/* Content */}
                  <div className="flex-1 min-w-0 text-left">
                    <div className="font-semibold text-gray-900 truncate">
                      {user.username || user.email?.split('@')[0]}
                    </div>
                    <div className="text-sm text-gray-500 truncate">
                      {user.email}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        ) : (
          /* Show conversations when not searching */
          conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center px-6">
              <div className="w-24 h-24 rounded-full border-2 border-gray-900 flex items-center justify-center mb-4">
                <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </div>
              <h3 className="text-xl font-semibold mb-2">Your messages</h3>
              <p className="text-gray-500 text-sm">Search for users to start chatting</p>
            </div>
          ) : (
            <div>
              <div className="px-6 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wide">
                Conversations
              </div>
              {conversations.map((conv) => {
                const isSelected = selectedConversationId === conv.id
                
                return (
                  <button
                    key={conv.id}
                    onClick={() => onSelectConversation(conv.id, conv.otherUser)}
                    className={`w-full px-6 py-3 flex items-center gap-4 hover:bg-gray-50 transition-colors ${
                      isSelected ? 'bg-gray-100' : ''
                    }`}
                  >
                    {/* Avatar */}
                    <div className={`flex-shrink-0 w-14 h-14 rounded-full ${getAvatarColor(conv.otherUser?.id)} flex items-center justify-center text-white font-semibold text-lg`}>
                      {getInitials(conv.otherUser?.username || conv.otherUser?.email)}
                    </div>
                    
                    {/* Content */}
                    <div className="flex-1 min-w-0 text-left">
                      <div className="font-semibold text-gray-900 truncate">
                        {conv.otherUser?.username || conv.otherUser?.email?.split('@')[0]}
                      </div>
                      <div className="text-sm text-gray-500 truncate">
                        Active now
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )
        )}
      </div>
    </div>
  )
}
