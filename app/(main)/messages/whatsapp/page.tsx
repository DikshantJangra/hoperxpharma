'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import {
  FaWhatsapp, FaSearch, FaPaperPlane, FaCheck, FaCheckDouble,
  FaEllipsisV, FaPlus, FaFilter, FaBolt, FaPaperclip, FaSmile,
  FaPlug, FaUser, FaInfoCircle, FaPhone, FaCalendarAlt, FaShieldAlt,
  FaTimes
} from 'react-icons/fa';
import { whatsappApi, Conversation, Message } from '@/lib/api/whatsapp';
import { apiClient } from '@/lib/api/client';
import { useAuthStore } from '@/lib/store/auth-store';
import TemplateSelector from '@/components/integrations/whatsapp/TemplateSelector';
import SessionExpiryTimer from '@/components/messages/whatsapp/SessionExpiryTimer';
import StartChatModal from '@/components/messages/whatsapp/StartChatModal';
import { motion, AnimatePresence } from 'framer-motion';

export default function WhatsAppMessagesPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageInput, setMessageInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [showTemplateSelector, setShowTemplateSelector] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [showPatientInfo, setShowPatientInfo] = useState(false);
  const [showStartChat, setShowStartChat] = useState(false);
  const [isInternalMode, setIsInternalMode] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const quickReplies = [
    { cmd: '/hours', text: "Our pharmacy hours are Mon-Fri 9am-7pm, Sat 10am-4pm. We're closed on Sundays." },
    { cmd: '/insurance', text: "Please send a clear photo of the front and back of your insurance card so we can process your claim." },
    { cmd: '/ready', text: "Your prescription is ready for pickup! Please bring your ID." },
    { cmd: '/delivery', text: "We offer free home delivery! Would you like us to schedule this for you?" },
    { cmd: '/refill', text: "It looks like you're due for a refill. Should we go ahead and process that for you?" },
  ];

  const { primaryStore } = useAuthStore();
  const storeId = primaryStore?.id;
  const [connectionStatus, setConnectionStatus] = useState<'checking' | 'connected' | 'disconnected'>('checking');
  const [isSandboxAccount, setIsSandboxAccount] = useState(false);
  const [apiError, setApiError] = useState(false);

  // Initial load and connection check
  useEffect(() => {
    let mounted = true;

    const checkAndLoad = async () => {
      if (!storeId) {
        setLoading(false);
        return;
      }

      try {
        const status = await whatsappApi.getStatus(storeId);
        if (!mounted) return;

        if (status && status.status === 'ACTIVE') {
          setConnectionStatus('connected');
          setApiError(false);
          // Standard Meta Sandbox numbers start with 1555
          setIsSandboxAccount(status.phoneNumber?.startsWith('1555') || false);
          const response = await whatsappApi.getConversations(storeId);
          setConversations(response.conversations);
        } else {
          setConnectionStatus('disconnected');
        }
      } catch (error: any) {
        if (!mounted) return;
        console.error('WhatsApp Error:', error);
        if (error?.status === 401) setApiError(true);
        else setConnectionStatus('disconnected');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    checkAndLoad();
    return () => { mounted = false; };
  }, [storeId]);

  // Polling for new content
  useEffect(() => {
    if (connectionStatus !== 'connected' || !storeId || apiError) return;

    const interval = setInterval(async () => {
      try {
        const response = await whatsappApi.getConversations(storeId, { search: searchQuery });
        setConversations(response.conversations);

        if (selectedConversation) {
          const msgResponse = await whatsappApi.getMessages(selectedConversation.id);
          setMessages(msgResponse.messages);
        }
      } catch (e) {
        console.warn('Polling error:', e);
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [connectionStatus, selectedConversation, storeId, apiError, searchQuery]);

  // Load messages when selecting a chat
  useEffect(() => {
    if (selectedConversation) {
      loadMessages(selectedConversation.id);
      // Mark as read (implicitly via API backend usually, but here we update UI)
      setConversations(prev => prev.map(c =>
        c.id === selectedConversation.id ? { ...c, unreadCount: 0 } : c
      ));
    }
  }, [selectedConversation]);

  const loadMessages = async (conversationId: string) => {
    try {
      const response = await whatsappApi.getMessages(conversationId);
      setMessages(response.messages);
    } catch (error) {
      console.error('Failed to load messages:', error);
    }
  };

  const refreshConversations = async () => {
    if (!storeId) return;
    try {
      const response = await whatsappApi.getConversations(storeId, { search: searchQuery });
      setConversations(response.conversations);
    } catch (e) {
      console.error('Refresh error:', e);
    }
  };

  const [msgSearchQuery, setMsgSearchQuery] = useState('');
  const [isMsgSearching, setIsMsgSearching] = useState(false);

  const filteredMessages = useMemo(() => {
    if (!msgSearchQuery) return messages;
    const q = msgSearchQuery.toLowerCase();
    return messages.filter(m => m.body?.toLowerCase().includes(q));
  }, [messages, msgSearchQuery]);

  const handleSend = async () => {
    if (!messageInput.trim() || !selectedConversation || sending) return;

    const tempMessage: Message = {
      id: 'temp-' + Date.now(),
      conversationId: selectedConversation.id,
      direction: 'outbound',
      type: 'text',
      body: messageInput,
      createdAt: new Date().toISOString(),
      status: 'sent',
    };

    setMessages(prev => [...prev, tempMessage]);
    setMessageInput('');
    setSending(true);

    try {
      await whatsappApi.sendMessage({
        conversationId: selectedConversation.id,
        body: messageInput.trim(),
        isInternalNote: isInternalMode,
      });
      setIsInternalMode(false); // Reset after sending

      // Update local conversation state to re-activate session window
      setConversations(prev => prev.map(c =>
        c.id === selectedConversation.id
          ? { ...c, sessionActive: true, lastMessageAt: new Date().toISOString(), lastMessageBody: messageInput }
          : c
      ));

      await loadMessages(selectedConversation.id);
    } catch (error: any) {
      alert(`Failed: ${error.message}`);
      setMessages(prev => prev.filter(m => m.id !== tempMessage.id));
    } finally {
      setSending(false);
    }
  };

  const handleTemplateSend = async (template: any) => {
    if (!selectedConversation) return;
    try {
      setShowTemplateSelector(false);
      await whatsappApi.sendTemplate({
        conversationId: selectedConversation.id,
        templateName: template.name,
        language: template.language,
        components: []
      });
      await loadMessages(selectedConversation.id);
    } catch (error: any) {
      alert(`Template Failed: ${error.message}`);
    }
  };

  const handleUpdateStatus = async (convId: string, status: 'open' | 'pending' | 'resolved' | 'archived') => {
    try {
      await whatsappApi.updateConversationStatus(convId, status);
      setConversations(prev => prev.map(c =>
        c.id === convId ? { ...c, status } : c
      ));
      if (selectedConversation?.id === convId) {
        setSelectedConversation(prev => prev ? { ...prev, status } : null);
      }
    } catch (error: any) {
      console.error('Failed to update status:', error);
      alert(`Failed to update status: ${error.message}`);
    }
  };

  const handleRegisterConsent = async () => {
    if (!selectedConversation) return;
    try {
      await whatsappApi.registerConsent({
        storeId: storeId!,
        phoneNumber: selectedConversation.phoneNumber,
        status: 'GRANTED'
      });
      alert('Consent registered successfully!');
    } catch (error: any) {
      console.error('Failed to register consent:', error);
      alert(`Failed to register consent: ${error.message}`);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const filteredConversations = useMemo(() => {
    let result = conversations;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(c =>
        c.displayName?.toLowerCase().includes(q) || c.phoneNumber.includes(q)
      );
    }
    if (filter === 'unread') {
      result = result.filter(c => c.unreadCount > 0);
    }
    return result;
  }, [conversations, searchQuery, filter]);

  const formatTime = (timestamp?: string) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const now = new Date();
    if (date.toDateString() === now.toDateString()) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-500 font-bold text-xs uppercase tracking-widest">Secure Handshake...</p>
        </div>
      </div>
    );
  }

  if (connectionStatus === 'disconnected') {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center bg-slate-50">
        <div className="max-w-md w-full p-8 bg-white rounded-3xl shadow-xl border border-slate-200 text-center">
          <div className="w-20 h-20 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <FaWhatsapp className="w-10 h-10 text-emerald-600" />
          </div>
          <h1 className="text-2xl font-black text-slate-900 mb-2">WhatsApp Offline</h1>
          <p className="text-slate-500 text-sm mb-8 leading-relaxed">
            Your WhatsApp Business Account is not yet integrated. Connect now to start messaging patients securely.
          </p>
          <a href="/integrations/whatsapp" className="inline-flex items-center gap-3 px-8 py-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-bold transition-all shadow-lg shadow-emerald-600/20 active:scale-95">
            <FaPlug /> Setup Integration
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-73px)] bg-slate-50 overflow-hidden font-sans">
      {/* Sidebar: Chat List */}
      <div className="w-[400px] flex flex-col bg-white border-r border-slate-100 relative z-20 shadow-xl shadow-slate-200/50">
        <div className="p-6 pb-4">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="bg-emerald-100 p-2.5 rounded-xl">
                <FaWhatsapp className="text-emerald-600 w-5 h-5" />
              </div>
              <h1 className="text-xl font-black text-slate-900 tracking-tight">Messages</h1>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setFilter(filter === 'all' ? 'unread' : 'all')}
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${filter === 'unread' ? 'bg-emerald-600 text-white' : 'bg-slate-50 text-slate-400 hover:bg-slate-100'}`}
              >
                <FaFilter className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setShowStartChat(true)}
                className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center hover:bg-emerald-100 transition-all border border-emerald-100 shadow-sm"
              >
                <FaPlus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="relative group">
            <FaSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300 group-focus-within:text-emerald-500 transition-colors" />
            <input
              type="text"
              placeholder="Search patients or conversations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-100 rounded-2xl pl-12 pr-4 py-3.5 text-sm focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/5 outline-none transition-all placeholder:text-slate-400 font-medium"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-4 custom-scrollbar space-y-2">
          {filteredConversations.length === 0 ? (
            <div className="py-20 text-center">
              <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-slate-100">
                <FaSearch className="text-slate-300 w-6 h-6" />
              </div>
              <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">No matching chats</p>
            </div>
          ) : (
            <>
              {filteredConversations.map(conv => (
                <button
                  key={conv.id}
                  onClick={() => setSelectedConversation(conv)}
                  className={`w-full group p-4 rounded-3xl transition-all relative ${selectedConversation?.id === conv.id ? 'bg-emerald-600 shadow-xl shadow-emerald-600/20' : 'hover:bg-slate-50'}`}
                >
                  <div className="flex gap-4">
                    <div className="relative shrink-0">
                      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center font-black text-lg ${selectedConversation?.id === conv.id ? 'bg-white/20 text-white shadow-inner' : 'bg-slate-100 text-slate-600'}`}>
                        {conv.patient ? (
                          <div className="relative">
                            {conv.patient.firstName[0]}{conv.patient.lastName[0]}
                            {conv.patient.riskLevel === 'HIGH' && (
                              <span className="absolute -bottom-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white" />
                            )}
                          </div>
                        ) : (
                          conv.displayName?.[0] || <FaUser size={20} />
                        )}
                      </div>
                      {conv.unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 w-6 h-6 bg-red-500 text-white text-[10px] font-black border-4 border-white rounded-full flex items-center justify-center">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <div className="flex justify-between items-baseline mb-1">
                        <h3 className={`text-sm font-bold truncate ${selectedConversation?.id === conv.id ? 'text-white' : 'text-slate-900 font-heavy'}`}>
                          {conv.patient ? `${conv.patient.firstName} ${conv.patient.lastName}` : (conv.displayName || conv.phoneNumber)}
                        </h3>
                        <span className={`text-[10px] font-bold shrink-0 ${selectedConversation?.id === conv.id ? 'text-emerald-100' : 'text-slate-400 opacity-60'}`}>
                          {formatTime(conv.lastMessageAt)}
                        </span>
                      </div>
                      <p className={`text-xs truncate leading-relaxed ${selectedConversation?.id === conv.id ? 'text-emerald-50/80' : 'text-slate-500 font-medium'}`}>
                        {conv.lastMessageBody || 'Start a new conversation'}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Main Thread Content */}
      <div className="flex-1 flex flex-col bg-white relative">
        <AnimatePresence mode="wait">
          {selectedConversation ? (
            <motion.div
              key={selectedConversation.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col h-full bg-[#fbfcfd]"
            >
              {/* Thread Header */}
              <div className="h-20 bg-white/80 backdrop-blur-md border-b border-slate-100 flex items-center justify-between px-8 absolute top-0 left-0 right-0 z-10">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center font-black text-slate-500">
                    {selectedConversation.patient ? `${selectedConversation.patient.firstName[0]}${selectedConversation.patient.lastName[0]}` : (selectedConversation.displayName?.[0] || 'P')}
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-slate-900 tracking-tight">
                      {selectedConversation.patient ? `${selectedConversation.patient.firstName} ${selectedConversation.patient.lastName}` : (selectedConversation.displayName || 'Patient Account')}
                    </h2>
                    <div className="flex items-center gap-2">
                      <p className="text-[11px] font-bold text-slate-400">{selectedConversation.phoneNumber}</p>
                      <span className="w-1 h-1 bg-slate-300 rounded-full" />
                      <SessionExpiryTimer lastCustomerMessageAt={selectedConversation.lastCustomerMessageAt} />
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {isMsgSearching ? (
                    <motion.div
                      initial={{ width: 0, opacity: 0 }}
                      animate={{ width: 200, opacity: 1 }}
                      className="relative"
                    >
                      <input
                        autoFocus
                        type="text"
                        placeholder="Search messages..."
                        value={msgSearchQuery}
                        onChange={(e) => setMsgSearchQuery(e.target.value)}
                        onBlur={() => !msgSearchQuery && setIsMsgSearching(false)}
                        className="w-full bg-slate-50 border border-slate-100 rounded-xl px-4 py-2 text-xs outline-none focus:border-emerald-500 transition-all font-bold"
                      />
                      <button
                        onClick={() => { setMsgSearchQuery(''); setIsMsgSearching(false); }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 group"
                      >
                        <FaTimes size={10} />
                      </button>
                    </motion.div>
                  ) : (
                    <button
                      onClick={() => setIsMsgSearching(true)}
                      className="w-10 h-10 rounded-xl bg-slate-50 text-slate-400 flex items-center justify-center border border-slate-100 hover:bg-slate-100 transition-colors"
                    >
                      <FaSearch className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => handleUpdateStatus(selectedConversation.id, 'resolved')}
                    className="w-10 h-10 rounded-xl bg-slate-50 text-slate-400 flex items-center justify-center border border-slate-100 hover:bg-emerald-50 hover:text-emerald-600 transition-all font-bold"
                  >
                    <FaCheck size={14} />
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(selectedConversation.id, 'archived')}
                    className="w-10 h-10 rounded-xl bg-slate-50 text-slate-400 flex items-center justify-center border border-slate-100 hover:bg-slate-100 transition-all"
                  >
                    <FaEllipsisV size={14} />
                  </button>
                  <button className="w-10 h-10 rounded-xl bg-slate-50 text-slate-400 flex items-center justify-center border border-slate-100 hover:bg-slate-100 transition-colors tooltip" title="Call Patient">
                    <FaPhone className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setShowPatientInfo(!showPatientInfo)}
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${showPatientInfo ? 'bg-emerald-100 text-emerald-600 border-emerald-200' : 'bg-slate-50 text-slate-400 border-slate-100'}`}
                  >
                    <FaInfoCircle className="w-3.5 h-3.5" />
                  </button>
                  <div className="h-6 w-[1px] bg-slate-100 mx-1" />
                  <button className="w-10 h-10 rounded-xl bg-slate-50 text-slate-400 flex items-center justify-center border border-slate-100 hover:bg-slate-100">
                    <FaEllipsisV className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-10 pt-28 space-y-6 custom-scrollbar bg-pattern">
                {filteredMessages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 opacity-20">
                    <FaWhatsapp size={40} className="mb-4" />
                    <p className="text-xs font-black uppercase tracking-widest">
                      {msgSearchQuery ? 'No messages match search' : 'End-to-End Encrypted'}
                    </p>
                  </div>
                ) : (
                  filteredMessages.map((msg, idx) => {
                    const isOut = msg.direction === 'outbound';
                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}
                      >
                        <div className={`relative max-w-[75%] px-6 py-4 rounded-3xl shadow-sm text-sm group ${msg.isInternalNote
                          ? 'bg-amber-100 border border-amber-200 text-amber-900 rounded-tr-none'
                          : isOut
                            ? 'bg-emerald-600 text-white rounded-tr-none'
                            : 'bg-white border border-slate-100 text-slate-800 rounded-tl-none'
                          }`}>
                          {msg.isInternalNote && (
                            <div className="flex items-center gap-1.5 mb-1 opacity-60">
                              <FaShieldAlt size={10} />
                              <span className="text-[9px] font-black uppercase tracking-widest">Internal Note</span>
                            </div>
                          )}
                          {msg.type === 'image' && msg.mediaUrl && (
                            <div className="mb-2 -mx-2 -mt-1">
                              <img src={msg.mediaUrl} alt="WhatsApp Media" className="rounded-2xl max-h-60 w-full object-cover shadow-sm bg-slate-100" />
                            </div>
                          )}

                          {msg.type === 'document' && (
                            <div className={`mb-2 p-3 rounded-2xl flex items-center gap-3 border ${isOut ? 'bg-white/10 border-white/20' : 'bg-slate-50 border-slate-100'}`}>
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isOut ? 'bg-white/20 text-white' : 'bg-white text-emerald-600 shadow-sm'}`}>
                                <FaPaperclip size={14} />
                              </div>
                              <div className="min-w-0">
                                <p className={`text-[11px] font-black truncate ${isOut ? 'text-white' : 'text-slate-900'}`}>Document Received</p>
                                <a href={msg.mediaUrl} target="_blank" className={`text-[9px] font-bold uppercase tracking-widest ${isOut ? 'text-emerald-100' : 'text-emerald-600'}`}>Download File</a>
                              </div>
                            </div>
                          )}

                          {msg.type === 'template' && (
                            <div className={`mb-2 p-3 rounded-2xl border ${isOut ? 'bg-white/10 border-white/20' : 'bg-slate-50 border-slate-100'}`}>
                              <div className="flex items-center gap-2 mb-1">
                                <FaBolt size={10} className={isOut ? 'text-emerald-200' : 'text-emerald-600'} />
                                <span className={`text-[10px] font-black uppercase tracking-widest ${isOut ? 'text-white' : 'text-slate-900'}`}>Template Message</span>
                              </div>
                              <p className="opacity-90 leading-tight italic">{msg.body}</p>
                            </div>
                          )}

                          {msg.type !== 'image' && msg.type !== 'document' && (
                            <p className="leading-relaxed font-medium whitespace-pre-wrap">{msg.body}</p>
                          )}

                          <div className={`flex items-center gap-1.5 justify-end mt-2 opacity-50 ${isOut ? 'text-white' : 'text-slate-400'}`}>
                            <span className="text-[9px] font-black uppercase">{formatTime(msg.createdAt)}</span>
                            {isOut && (
                              msg.status === 'read' ? <FaCheckDouble size={10} className="text-emerald-200" /> :
                                msg.status === 'delivered' ? <FaCheckDouble size={10} /> : <FaCheck size={10} />
                            )}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input Area */}
              <div className="p-6 bg-white/80 backdrop-blur-xl border-t border-slate-100">
                {(selectedConversation.sessionActive || (process.env.NODE_ENV !== 'production' && isSandboxAccount)) ? (
                  <div className="max-w-4xl mx-auto flex items-end gap-3">
                    <div className="flex shrink-0 mb-1">
                      <button className="w-12 h-12 flex items-center justify-center text-slate-400 hover:bg-slate-50 rounded-2xl transition-all">
                        <FaSmile size={20} />
                      </button>
                      <button className="w-12 h-12 flex items-center justify-center text-slate-400 hover:bg-slate-50 rounded-2xl transition-all">
                        <FaPaperclip size={18} />
                      </button>
                    </div>
                    <div className="flex-1 relative group">
                      <AnimatePresence>
                        {showQuickReplies && (
                          <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 10 }}
                            className="absolute bottom-full left-0 mb-4 w-72 bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden z-30"
                          >
                            <div className="p-3 border-b border-slate-50">
                              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Quick Replies</p>
                            </div>
                            <div className="max-h-60 overflow-y-auto">
                              {quickReplies.filter(r => r.cmd.startsWith(messageInput.toLowerCase()) || messageInput === '/').map((reply, i) => (
                                <button
                                  key={i}
                                  onClick={() => {
                                    setMessageInput(reply.text);
                                    setShowQuickReplies(false);
                                  }}
                                  className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-center justify-between group"
                                >
                                  <span className="text-xs font-bold text-slate-700">{reply.cmd}</span>
                                  <span className="text-[10px] text-slate-400 group-hover:text-emerald-500 transition-colors italic truncate ml-4">Use snippet</span>
                                </button>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <textarea
                        rows={1}
                        value={messageInput}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleSend();
                          }
                          if (e.key === 'Escape') {
                            setShowQuickReplies(false);
                          }
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          setMessageInput(val);
                          setShowQuickReplies(val.startsWith('/'));

                          e.target.style.height = 'auto';
                          e.target.style.height = e.target.scrollHeight + 'px';
                        }}
                        placeholder={isInternalMode ? "Add internal note for staff..." : "Write your message..."}
                        className={`w-full border rounded-3xl px-6 py-4 text-sm focus:ring-4 outline-none transition-all placeholder:text-slate-400 font-medium max-h-40 overflow-y-auto resize-none shadow-sm ${isInternalMode
                          ? 'bg-amber-50 border-amber-200 focus:bg-white focus:ring-amber-500/10 focus:border-amber-500'
                          : 'bg-slate-50 border-slate-200 focus:bg-white focus:ring-emerald-500/10 focus:border-emerald-500'
                          }`}
                      />
                    </div>

                    <div className="flex gap-2 shrink-0 mb-0.5">
                      <button
                        onClick={() => setIsInternalMode(!isInternalMode)}
                        className={`w-14 h-14 rounded-2xl flex flex-col items-center justify-center transition-all border ${isInternalMode
                          ? 'bg-amber-600 border-amber-600 text-white shadow-lg shadow-amber-600/20'
                          : 'bg-white border-slate-100 text-slate-400 hover:bg-slate-50'
                          }`}
                      >
                        <FaShieldAlt size={16} />
                        <span className="text-[7px] font-black uppercase tracking-tighter mt-1">{isInternalMode ? 'Note ON' : 'Note'}</span>
                      </button>
                      <button
                        onClick={handleSend}
                        disabled={!messageInput.trim() || sending}
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-xl active:scale-95 transition-all ${isInternalMode
                          ? 'bg-amber-700 hover:bg-amber-800 text-white shadow-amber-700/20'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20'
                          } disabled:bg-slate-100 disabled:text-slate-300 disabled:shadow-none`}
                      >
                        <FaPaperPlane className="pl-0.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="max-w-2xl mx-auto bg-amber-50 border border-amber-100 rounded-3xl p-6 flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-amber-100 rounded-2xl flex items-center justify-center text-amber-600 mb-4">
                      <FaBolt />
                    </div>
                    <h3 className="font-black text-slate-900 mb-1">Interactive Window Expired</h3>
                    <p className="text-amber-700 text-xs font-medium leading-relaxed mb-6">Patient hasn't messaged in 24 hours. You must use a pre-approved template to re-initiate contact.</p>
                    <button
                      onClick={() => setShowTemplateSelector(true)}
                      className="h-12 px-10 bg-amber-600 hover:bg-amber-700 text-white rounded-2xl font-bold text-xs shadow-xl shadow-amber-600/30 active:scale-95 transition-all"
                    >
                      RE-INITIATE CONVERSATION
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex-1 flex flex-col items-center justify-center relative bg-white"
            >
              {/* Premium Mesh Background (Onboarding Style) */}
              <div className="absolute inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full bg-emerald-100/30 blur-[100px]" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-blue-50/40 blur-[100px]" />
              </div>

              <div className="relative z-10 flex flex-col items-center text-center max-w-xl px-10">
                <div className="w-24 h-24 bg-emerald-600 rounded-3xl flex items-center justify-center shadow-2xl shadow-emerald-600/30 rotate-12 mb-10">
                  <FaWhatsapp className="w-12 h-12 text-white -rotate-12" />
                </div>

                <h1 className="text-4xl font-black text-slate-900 tracking-tight mb-4">
                  Secure Communication <br /> <span className="text-emerald-600">Reimagined.</span>
                </h1>
                <p className="text-slate-500 text-sm font-medium leading-relaxed mb-12">
                  Empowering HopeRx pharmacies with seamless Meta-integrated messaging. Send prescriptions, follow-ups, and care reminders directly to patient devices.
                </p>

                <div className="grid grid-cols-2 gap-6 w-full">
                  {[
                    { icon: FaShieldAlt, title: "HIPAA Secure", desc: "Private channel" },
                    { icon: FaCalendarAlt, title: "Care Sync", desc: "Patient follow-ups" },
                    { icon: FaPlug, title: "Live Session", desc: "Real-time chat" },
                    { icon: FaBolt, title: "Quick Templates", desc: "One-click send" }
                  ].map((feature, i) => (
                    <div key={i} className="bg-white/50 backdrop-blur-sm border border-slate-100 p-5 rounded-3xl text-left">
                      <div className="w-8 h-8 bg-slate-50 rounded-xl flex items-center justify-center text-emerald-600 mb-3 border border-slate-100">
                        <feature.icon size={12} />
                      </div>
                      <h4 className="text-[11px] font-black text-slate-900 mb-0.5 uppercase tracking-wide">{feature.title}</h4>
                      <p className="text-[10px] text-slate-400 font-bold opacity-60 uppercase">{feature.desc}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-16 flex items-center gap-2 opacity-30 grayscale pointer-events-none">
                  <FaWhatsapp />
                  <span className="text-[9px] font-black uppercase tracking-[0.3em]">Meta Verified Provider</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Patient Context Sidebar (Optional) */}
        <AnimatePresence>
          {showPatientInfo && selectedConversation && (
            <motion.div
              initial={{ x: 350 }}
              animate={{ x: 0 }}
              exit={{ x: 350 }}
              className="w-[350px] bg-white border-l border-slate-100 absolute top-0 bottom-0 right-0 z-50 shadow-2xl flex flex-col"
            >
              <div className="p-8 pb-4">
                <div className="flex justify-between items-center mb-10">
                  <h2 className="text-lg font-black text-slate-900">Patient Details</h2>
                  <button onClick={() => setShowPatientInfo(false)} className="w-10 h-10 rounded-xl hover:bg-slate-50 flex items-center justify-center text-slate-400 transition-colors">
                    <FaTimes className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-center mb-10">
                  <div className="w-24 h-24 bg-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4 font-black text-2xl text-slate-400">
                    {selectedConversation.displayName?.[0] || 'P'}
                  </div>
                  <div className="flex flex-col">
                    <h2 className="text-base font-black text-slate-900 leading-tight">
                      {selectedConversation.patient ? `${selectedConversation.patient.firstName} ${selectedConversation.patient.lastName}` : (selectedConversation.displayName || selectedConversation.phoneNumber)}
                    </h2>
                    <div className="flex items-center gap-2 mt-1">
                      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                        {selectedConversation.phoneNumber}
                      </p>
                      {selectedConversation.patient && (
                        <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase ${selectedConversation.patient.riskLevel === 'HIGH' ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'}`}>
                          {selectedConversation.patient.riskLevel || 'Stable'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-6">
                  {selectedConversation.patient ? (
                    <div className="space-y-3">
                      <div className="p-4 bg-slate-50 rounded-3xl border border-slate-100">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2">Patient Details</p>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <p className="text-[10px] font-black text-slate-900">{selectedConversation.patient.gender || 'Unknown'}</p>
                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">Gender</p>
                          </div>
                          <div>
                            <p className="text-[10px] font-black text-slate-900">{selectedConversation.patient.dateOfBirth ? new Date(selectedConversation.patient.dateOfBirth).toLocaleDateString() : '—'}</p>
                            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">Date of Birth</p>
                          </div>
                        </div>
                      </div>
                      <button className="w-full py-4 bg-white border border-slate-100 text-slate-900 text-[11px] font-black uppercase tracking-widest rounded-2xl hover:bg-slate-50 transition-colors flex items-center justify-center gap-2">
                        <FaUser className="text-emerald-500" /> Full Medical Profile
                      </button>
                    </div>
                  ) : (
                    <div className="p-6 bg-slate-50 rounded-3xl border border-dashed border-slate-200 text-center">
                      <FaUser className="text-slate-300 w-8 h-8 mx-auto mb-3" />
                      <p className="text-[11px] font-bold text-slate-500 mb-4">No matching patient record found for this number.</p>
                      <button
                        onClick={handleRegisterConsent}
                        className="px-6 py-3 bg-emerald-600 text-white text-[10px] font-black uppercase tracking-widest rounded-xl shadow-lg shadow-emerald-600/20 active:scale-95 transition-all"
                      >
                        Register Consent
                      </button>
                    </div>
                  )}
                  <div className="p-5 bg-slate-50 rounded-3xl border border-slate-100/50">
                    <h4 className="text-[9px] font-black uppercase text-slate-400 tracking-[0.2em] mb-4">Contextual Insights</h4>
                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-[11px] font-bold text-slate-500">Last Seen</span>
                        <span className="text-[11px] font-black text-slate-900">{formatTime(selectedConversation.lastMessageAt)}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-[11px] font-bold text-slate-500">Unread</span>
                        <span className="text-[11px] font-black text-emerald-600">{selectedConversation.unreadCount} Messages</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-[11px] font-bold text-slate-500">Status</span>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-lg border ${selectedConversation.sessionActive ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-red-50 text-red-600 border-red-100'}`}>
                          {selectedConversation.sessionActive ? 'ACTIVE' : 'EXPIRED'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button className="w-full h-14 bg-slate-900 hover:bg-black text-white rounded-2xl font-black text-xs tracking-widest uppercase transition-all shadow-xl shadow-slate-900/10 active:scale-95">
                    View Full Profile
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Start Chat Modal */}
      {showStartChat && storeId && (
        <StartChatModal
          storeId={storeId}
          onClose={() => setShowStartChat(false)}
          onSuccess={() => {
            refreshConversations();
            setShowStartChat(false);
          }}
        />
      )}

      {/* Template Selector Modal */}
      {showTemplateSelector && storeId && (
        <TemplateSelector
          isOpen={showTemplateSelector}
          onClose={() => setShowTemplateSelector(false)}
          onSelect={handleTemplateSend}
        />
      )}

      <style jsx global>{`
                .bg-pattern {
                    background-color: #f8f9fa;
                    background-image: 
                        radial-gradient(#e5e7eb 0.5px, transparent 0.5px);
                    background-size: 24px 24px;
                }
                .custom-scrollbar::-webkit-scrollbar {
                    width: 6px;
                }
                .custom-scrollbar::-webkit-scrollbar-track {
                    background: transparent;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb {
                    background: #e2e8f0;
                    border-radius: 10px;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                    background: #cbd5e1;
                }
            `}</style>
    </div>
  );
}
