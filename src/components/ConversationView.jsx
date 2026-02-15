import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'

export default function ConversationView({ conversationId, otherUser }) {
  const { profile } = useAuth()
  const [messages, setMessages] = useState([])
  const [newMessage, setNewMessage] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [filePreview, setFilePreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [showSizeError, setShowSizeError] = useState(false)
  const messagesEndRef = useRef(null)
  const fileInputRef = useRef(null)

  useEffect(() => {
    if (conversationId) {
      fetchMessages()
      subscribeToMessages()
    }

    return () => {
      supabase.removeAllChannels()
    }
  }, [conversationId])

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const fetchMessages = async () => {
    try {
      const { data, error } = await supabase
        .from('messages')
        .select(`
          *,
          sender:profiles!sender_id (
            id,
            username,
            email
          )
        `)
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })

      if (error) throw error
      setMessages(data || [])
    } catch (error) {
      console.error('Error fetching messages:', error)
    }
  }

  const subscribeToMessages = () => {
    const channel = supabase
      .channel(`conversation:${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        async (payload) => {
          const { data } = await supabase
            .from('messages')
            .select(`
              *,
              sender:profiles!sender_id (
                id,
                username,
                email
              )
            `)
            .eq('id', payload.new.id)
            .single()

          if (data) {
            setMessages((current) => [...current, data])
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }

  const handleFileSelect = (e) => {
    const file = e.target.files[0]
    if (!file) return

    // Check file size (10MB limit)
    const maxSize = 10 * 1024 * 1024 // 10MB
    if (file.size > maxSize) {
      setShowSizeError(true)
      if (fileInputRef.current) fileInputRef.current.value = ''
      return
    }

    setSelectedFile(file)

    // Create preview for images
    if (file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onloadend = () => {
        setFilePreview(reader.result)
      }
      reader.readAsDataURL(file)
    } else {
      setFilePreview(null)
    }
  }

  const uploadFile = async (file) => {
    try {
      const fileExt = file.name.split('.').pop()
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`
      const filePath = `${profile.id}/${fileName}`

      const { data, error: uploadError } = await supabase.storage
        .from('chat-media')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false
        })

      if (uploadError) throw uploadError

      // Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('chat-media')
        .getPublicUrl(filePath)

      return publicUrl
    } catch (error) {
      console.error('Error in uploadFile:', error)
      throw error
    }
  }

  const sendMessage = async (e) => {
    e.preventDefault()
    if ((!newMessage.trim() && !selectedFile) || loading) return

    setLoading(true)
    try {
      let mediaUrl = null
      let mediaType = null

      // Upload file if selected
      if (selectedFile) {
        try {
          mediaUrl = await uploadFile(selectedFile)
          mediaType = selectedFile.type
        } catch (uploadError) {
          console.error('File upload failed:', uploadError)
          
          if (uploadError.message?.includes('not found')) {
            alert('Storage bucket not set up. Please check setup guide.')
          } else if (uploadError.message?.includes('permission')) {
            alert('Storage permission error. Please check bucket policies.')
          } else {
            alert(`Upload failed: ${uploadError.message || 'Unknown error'}`)
          }
          
          setLoading(false)
          return
        }
      }

      const { error } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: profile.id,
          content: newMessage.trim() || null,
          media_url: mediaUrl,
          media_type: mediaType,
        })

      if (error) throw error

      setNewMessage('')
      setSelectedFile(null)
      setFilePreview(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    } catch (error) {
      console.error('Error sending message:', error)
      alert(`Failed to send message: ${error.message || 'Unknown error'}`)
    } finally {
      setLoading(false)
    }
  }

  const formatTime = (timestamp) => {
    const date = new Date(timestamp)
    const now = new Date()
    const diffInHours = (now - date) / (1000 * 60 * 60)

    if (diffInHours < 24) {
      return date.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      })
    } else {
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })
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

  const isImageFile = (mediaType) => {
    return mediaType?.startsWith('image/')
  }

  const getFileName = (url) => {
    return url?.split('/').pop()?.split('-').slice(1).join('-') || 'File'
  }

  if (!conversationId) {
    return (
      <div className="flex-1 flex items-center justify-center bg-white">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-24 h-24 rounded-full border-2 border-gray-900 mb-6">
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
            </svg>
          </div>
          <h3 className="text-2xl font-semibold text-gray-900 mb-2">Your messages</h3>
          <p className="text-gray-500">Send private messages to a friend</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col bg-white">
      {/* Header */}
      <div className="px-6 py-3 border-b border-gray-200 flex items-center">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-full ${getAvatarColor(otherUser?.id)} flex items-center justify-center text-white font-semibold`}>
            {getInitials(otherUser?.username || otherUser?.email)}
          </div>
          <div>
            <div className="font-semibold text-sm">
              {otherUser?.username || otherUser?.email?.split('@')[0]}
            </div>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className={`w-16 h-16 mx-auto rounded-full ${getAvatarColor(otherUser?.id)} flex items-center justify-center text-white font-bold text-2xl mb-4`}>
                {getInitials(otherUser?.username || otherUser?.email)}
              </div>
              <h3 className="font-semibold text-lg mb-1">
                {otherUser?.username || otherUser?.email?.split('@')[0]}
              </h3>
              <p className="text-gray-500 text-sm mb-4">{otherUser?.email}</p>
              <p className="text-gray-500 text-sm">Send a message to start the conversation</p>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            {messages.map((message, index) => {
              const isOwnMessage = message.sender_id === profile.id
              const prevMessage = messages[index - 1]
              const showTime = !prevMessage || 
                new Date(message.created_at) - new Date(prevMessage.created_at) > 60000 ||
                prevMessage.sender_id !== message.sender_id
              
              return (
                <div key={message.id}>
                  {showTime && (
                    <div className="text-center my-4">
                      <span className="text-xs text-gray-500">
                        {formatTime(message.created_at)}
                      </span>
                    </div>
                  )}
                  <div className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}>
                    <div className={`flex flex-col ${isOwnMessage ? 'items-end' : 'items-start'}`}>
                      {/* Media - Instagram style */}
                      {message.media_url && isImageFile(message.media_type) && (
                        <div className="mb-1">
                          <img 
                            src={message.media_url} 
                            alt="Shared media"
                            className="max-w-xs lg:max-w-sm rounded-2xl cursor-pointer shadow-sm hover:shadow-md transition-shadow"
                            onClick={() => window.open(message.media_url, '_blank')}
                            style={{ maxHeight: '400px', objectFit: 'cover' }}
                          />
                        </div>
                      )}
                      
                      {/* Document (non-image) */}
                      {message.media_url && !isImageFile(message.media_type) && (
                        <div className="mb-1">
                          <a
                            href={message.media_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`flex items-center gap-2 px-4 py-3 rounded-2xl shadow-sm hover:shadow-md transition-shadow ${
                              isOwnMessage 
                                ? 'bg-yellow-500 text-white' 
                                : 'bg-gray-100 text-gray-900'
                            }`}
                          >
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                            </svg>
                            <span className="text-sm font-medium truncate max-w-[200px]">{getFileName(message.media_url)}</span>
                            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                            </svg>
                          </a>
                        </div>
                      )}

                      {/* Text (if exists) */}
                      {message.content && (
                        <div
                          className={`px-4 py-2 rounded-3xl shadow-sm max-w-xs lg:max-w-md ${
                            isOwnMessage
                              ? 'bg-yellow-500 text-white'
                              : 'bg-gray-100 text-gray-900'
                          }`}
                        >
                          <p className="text-sm break-words">{message.content}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* File Preview */}
      {selectedFile && (
        <div className="px-6 py-2 border-t border-gray-200 bg-gray-50">
          <div className="flex items-center gap-3">
            {filePreview ? (
              <img src={filePreview} alt="Preview" className="w-16 h-16 object-cover rounded" />
            ) : (
              <div className="w-16 h-16 bg-gray-200 rounded flex items-center justify-center">
                <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{selectedFile.name}</p>
              <p className="text-xs text-gray-500">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>
            </div>
            <button
              onClick={() => {
                setSelectedFile(null)
                setFilePreview(null)
                if (fileInputRef.current) fileInputRef.current.value = ''
              }}
              className="p-1 hover:bg-gray-200 rounded-full transition-colors"
            >
              <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Input */}
      <div className="px-6 py-3 border-t border-gray-200">
        <form onSubmit={sendMessage} className="flex items-center gap-3">
          {/* Attachment button */}
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileSelect}
            accept="image/*,application/pdf,.doc,.docx,.txt,.csv,.xlsx,.xls"
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
            className="p-2 hover:bg-gray-100 rounded-full transition-colors disabled:opacity-50"
            title="Attach file"
          >
            <svg className="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
            </svg>
          </button>

          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Message..."
            disabled={loading}
            className="flex-1 px-4 py-2 border border-gray-300 rounded-full focus:outline-none focus:border-gray-400 text-sm disabled:opacity-50"
          />
          
          <button
            type="submit"
            disabled={loading || (!newMessage.trim() && !selectedFile)}
            className="font-semibold text-yellow-500 hover:text-yellow-600 disabled:opacity-50 disabled:text-gray-400 flex-shrink-0 transition-colors"
          >
            {loading ? 'Sending...' : 'Send'}
          </button>
        </form>
      </div>

      {/* 10MB Size Error Modal */}
      {showSizeError && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-sm mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">File Too Large</h3>
              </div>
            </div>
            <p className="text-gray-600 mb-6">
              Media over 10MB can't be sent. Please choose a smaller file.
            </p>
            <button
              onClick={() => setShowSizeError(false)}
              className="w-full py-2 bg-yellow-500 text-white font-semibold rounded-lg hover:bg-yellow-600 transition-colors"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
