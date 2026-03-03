'use client';

import { useState, useEffect } from 'react';
import { FiMail, FiSend, FiCheckCircle, FiAlertCircle, FiSettings, FiFileText, FiInbox, FiEdit3, FiClock, FiRefreshCw, FiPlus, FiStar, FiTrash2, FiChevronDown, FiChevronUp, FiExternalLink, FiPaperclip, FiFile, FiUsers, FiX } from 'react-icons/fi';
import { SiGmail } from 'react-icons/si';
import EmptyState from '@/components/messages/email/EmptyState';
import EmailConfigModal from '@/components/messages/email/EmailConfigModal';
import DeleteConfirmModal from '@/components/messages/email/DeleteConfirmModal';
import RecipientSelector from '@/components/messages/email/RecipientSelector';
import QuickGroupSelector from '@/components/messages/email/QuickGroupSelector';
import AttachmentUploader from '@/components/messages/email/AttachmentUploader';
import EmailShimmer, { LogsShimmer } from '@/components/messages/email/EmailShimmer';
import { getProviderWebmailLink, getProviderInfo } from '@/utils/emailProviderLinks';
import { apiClient } from '@/lib/api/client';

// Redesign Components
import EmailSidebar from '@/components/messages/email/redesign/EmailSidebar';
import EmailList from '@/components/messages/email/redesign/EmailList';
import EmailDetail from '@/components/messages/email/redesign/EmailDetail';
import ComposeModal from '@/components/messages/email/redesign/ComposeModal';
import SettingsView from '@/components/messages/email/redesign/SettingsView';

type EmailSection = 'compose' | 'inbox' | 'sent' | 'drafts' | 'scheduled' | 'starred' | 'all' | 'patients' | 'prescribers' | 'suppliers' | 'campaigns' | 'templates' | 'settings';

export default function EmailPage() {
  const [emailAccounts, setEmailAccounts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [accountToDelete, setAccountToDelete] = useState<any>(null);
  const [activeSection, setActiveSection] = useState<EmailSection>('compose');

  // Composer state
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [toRecipients, setToRecipients] = useState<any[]>([]);
  const [ccRecipients, setCcRecipients] = useState<any[]>([]);
  const [bccRecipients, setBccRecipients] = useState<any[]>([]);
  const [showCC, setShowCC] = useState(false);
  const [showBCC, setShowBCC] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachments, setAttachments] = useState<any[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [sendSuccess, setSendSuccess] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  // Email logs state
  const [emailLogs, setEmailLogs] = useState<any[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsPagination, setLogsPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [logsSearch, setLogsSearch] = useState('');

  useEffect(() => {
    // Small delay to ensure auth is ready
    const timer = setTimeout(() => {
      console.log('[EmailPage] Fetching email accounts...');
      fetchEmailAccounts();
    }, 500);
    return () => clearTimeout(timer);
  }, []);

  // Check for pre-filled email data from PO
  useEffect(() => {
    const composeData = sessionStorage.getItem('composeEmailData');
    if (composeData) {
      try {
        const data = JSON.parse(composeData);
        setToRecipients([{ email: data.to, name: data.to }]);
        setSubject(data.subject || '');
        setBody(data.body || '');
        setIsComposeOpen(true);
        
        // Clear the data after loading
        sessionStorage.removeItem('composeEmailData');
      } catch (error) {
        console.error('Failed to parse compose email data:', error);
      }
    }
  }, []);

  // Check for OAuth callback params on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const success = params.get('success');
    const email = params.get('email');
    const errorParam = params.get('error');

    console.log('[EmailPage] Checking OAuth callback params:', { success, email, errorParam });

    if (success === 'gmail_connected' || errorParam) {
      // OAuth callback detected - open modal to show result
      console.log('[EmailPage] OAuth callback detected, opening modal');
      setShowConfigModal(true);
    }
  }, []);

  const fetchEmailAccounts = async () => {
    setIsLoading(true);
    console.log('[EmailPage] Starting fetchEmailAccounts...');
    try {
      const response = await apiClient.get('/email/accounts');
      console.log('[EmailPage] Email accounts response:', response);
      const accounts = response.data?.accounts || [];
      setEmailAccounts(accounts);

      // Set primary account as default for composer
      const primaryAccount = accounts.find((acc: any) => acc.isPrimary);
      if (primaryAccount) {
        setSelectedAccountId(primaryAccount.id);
        console.log('[EmailPage] Primary account set:', primaryAccount.email);
      }
    } catch (error: any) {
      // Silently handle errors - email is optional feature
      if (error?.status !== 401) {
        console.error('[EmailPage] Failed to fetch email accounts:', error);
      }
    } finally {
      setIsLoading(false);
      console.log('[EmailPage] fetchEmailAccounts completed');
    }
  };

  const handleSetPrimary = async (accountId: string) => {
    try {
      await apiClient.put(`/email/accounts/${accountId}/primary`);
      await fetchEmailAccounts();
    } catch (error) {
      console.error('Failed to set primary account:', error);
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    const account = emailAccounts.find(acc => acc.id === accountId);
    if (!account) return;

    setAccountToDelete(account);
    setShowDeleteModal(true);
  };

  const confirmDeleteAccount = async () => {
    if (!accountToDelete) return;

    try {
      await apiClient.delete(`/email/accounts/${accountToDelete.id}`);
      setShowDeleteModal(false);
      setAccountToDelete(null);
      await fetchEmailAccounts();
    } catch (error: any) {
      alert(error.message || 'Failed to delete account');
    }
  };

  const fetchEmailLogs = async (page = logsPagination.page, search = logsSearch) => {
    setLogsLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: logsPagination.limit.toString(),
        ...(search && { search }),
      });

      const response = await apiClient.get(`/email/logs?${params}`);
      setEmailLogs(response.data?.logs || []);
      setLogsPagination({
        page: response.data?.page || 1,
        limit: logsPagination.limit,
        total: response.data?.total || 0,
        totalPages: response.data?.totalPages || 0,
      });
    } catch (error) {
      console.error('Failed to fetch email logs:', error);
    } finally {
      setLogsLoading(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendError(null);
    setIsSending(true);

    try {
      await apiClient.post('/email/send', {
        to: toRecipients[0]?.email || '', // Primary recipient
        cc: ccRecipients.map(r => r.email),
        bcc: bccRecipients.map(r => r.email),
        subject,
        bodyHtml: `<html><body style="font-family: Arial, sans-serif; line-height: 1.6;">${body.replace(/\n/g, '<br>')}</body></html>`,
        accountId: selectedAccountId || undefined,
        attachments: attachments.map(att => ({ filename: att.filename, path: att.path, contentType: att.mimeType })),
      });

      setSendSuccess(true);

      // Delete uploaded temp files
      for (const att of attachments) {
        try {
          await apiClient.delete(`/email/attachments/${att.filename}`);
        } catch (err) {
          console.error('Failed to delete temp file:', err);
        }
      }

      // Clear form
      setToRecipients([]);
      setCcRecipients([]);
      setBccRecipients([]);
      setSubject('');
      setBody('');
      setAttachments([]);

      // Auto-hide success message after 3 seconds
      setTimeout(() => setSendSuccess(false), 3000);
    } catch (error: any) {
      setSendError(error.message || 'Failed to send email');
    } finally {
      setIsSending(false);
    }
  };

  const handleReconnect = async () => {
    try {
      const returnPath = window.location.pathname;
      const response = await apiClient.get(`/email/gmail/auth-url?returnPath=${encodeURIComponent(returnPath)}`);
      const authUrl = response?.data?.authUrl || response?.authUrl;
      if (authUrl) {
        window.location.href = authUrl;
      }
    } catch (error) {
      console.error('Failed to get auth URL:', error);
      alert('Failed to initiate reconnection. Please try again from settings.');
    }
  };

  // Redesign state
  const [selectedEmail, setSelectedEmail] = useState<any>(null);
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('all');

  useEffect(() => {
    if (emailAccounts.length > 0) {
      fetchEmailLogs();
    }
  }, [emailAccounts]);

  // Filtered emails based on section and tab
  const filteredEmails = emailLogs.filter(email => {
    // Section-based filtering
    if (activeSection === 'sent') {
      if (email.status !== 'SENT' && email.status !== 'DELIVERED') return false;
    } else if (activeSection === 'scheduled') {
      if (email.status !== 'SCHEDULED') return false;
    } else if (activeSection === 'starred') {
      // In a real app we'd have an isStarred field
      return false; // Mocking starred as empty
    }

    // Smart Folders / Categories
    const recipient = Array.isArray(email.to) ? email.to[0] : email.to;
    const lowerTo = (recipient || '').toLowerCase();
    
    if (activeSection === 'patients') {
      if (lowerTo.includes('hospital') || lowerTo.includes('doctor') || lowerTo.includes('dr.') || lowerTo.includes('pharmacy') || lowerTo.includes('supplier')) return false;
    } else if (activeSection === 'prescribers') {
      if (!lowerTo.includes('doctor') && !lowerTo.includes('dr.')) return false;
    } else if (activeSection === 'suppliers') {
      if (!lowerTo.includes('pharmacy') && !lowerTo.includes('supplier') && !lowerTo.includes('orders')) return false;
    }

    // Tab-based filtering (All, Patients, etc.)
    if (activeTab === 'patients') {
        if (lowerTo.includes('doctor') || lowerTo.includes('dr.') || lowerTo.includes('pharmacy') || lowerTo.includes('supplier')) return false;
    } else if (activeTab === 'prescribers') {
        if (!lowerTo.includes('doctor') && !lowerTo.includes('dr.')) return false;
    } else if (activeTab === 'suppliers') {
        if (!lowerTo.includes('pharmacy') && !lowerTo.includes('supplier')) return false;
    }

    return true;
  });

  if (isLoading) {
    return <EmailShimmer />;
  }

  if (emailAccounts.length === 0) {
    const params = new URLSearchParams(window.location.search);
    const hasOAuthCallback = params.get('success') === 'gmail_connected' || params.get('error');

    if (showConfigModal || hasOAuthCallback) {
      return (
        <div className="h-full flex flex-col bg-white">
          <EmailConfigModal
            isOpen={true}
            onClose={() => {
              setShowConfigModal(false);
              window.history.replaceState({}, '', window.location.pathname);
            }}
            onSuccess={fetchEmailAccounts}
          />
        </div>
      );
    }
    return <EmptyState onConfigure={() => setShowConfigModal(true)} />;
  }

  const primaryAccount = emailAccounts.find(acc => acc.isPrimary) || emailAccounts[0];

  return (
    <div className="h-screen w-full flex bg-[#F9FAFB] text-gray-900 overflow-hidden font-sans">
      {/* Sidebar - Panel 1 */}
      <EmailSidebar
        activeSection={activeSection}
        setActiveSection={(s: any) => {
          setActiveSection(s);
          if (s !== 'settings') setSelectedEmail(null);
          // Auto-update tab if section matches a category
          if (s === 'patients' || s === 'prescribers' || s === 'suppliers') {
              setActiveTab(s);
          } else if (['inbox', 'sent', 'all'].includes(s)) {
              setActiveTab('all');
          }
        }}
        accounts={emailAccounts}
        primaryAccount={primaryAccount}
        unreadCount={emailLogs.filter(e => e.status !== 'SENT').length}
        onCompose={() => setIsComposeOpen(true)}
      />

      {/* Main Area (Middle + Right) */}
      <div className="flex-1 flex h-full overflow-hidden">
        {activeSection === 'settings' ? (
          <SettingsView
            accounts={emailAccounts}
            onAddAccount={() => setShowConfigModal(true)}
            onSetPrimary={handleSetPrimary}
            onDelete={handleDeleteAccount}
            onReconnect={handleReconnect}
          />
        ) : (
          <>
            {/* Middle List - Panel 2 */}
            <EmailList
              emails={filteredEmails}
              isLoading={logsLoading}
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              selectedEmailId={selectedEmail?.id}
              onSelectEmail={setSelectedEmail}
              onRefresh={() => fetchEmailLogs(logsPagination.page, logsSearch)}
              onSearch={(q) => {
                setLogsSearch(q);
                fetchEmailLogs(1, q);
              }}
              onStar={(email) => {
                alert(`Starred email from: ${Array.isArray(email.to) ? email.to[0] : email.to}`);
              }}
              onArchive={(email) => {
                alert(`Archived email: ${email.subject}`);
                setEmailLogs(emailLogs.filter(e => e.id !== email.id));
              }}
              onDelete={(email) => {
                if (confirm(`Move email "${email.subject}" to trash?`)) {
                  setEmailLogs(emailLogs.filter(e => e.id !== email.id));
                }
              }}
            />

            {/* Right Detail - Panel 3 */}
            <div className="flex-1 h-full bg-white relative">
              {selectedEmail ? (
                <EmailDetail
                  email={selectedEmail}
                  onClose={() => setSelectedEmail(null)}
                  onReply={() => setIsComposeOpen(true)}
                />
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center p-12 bg-gray-50/30">
                  <div className="w-24 h-24 bg-white rounded-3xl shadow-sm border border-gray-100 flex items-center justify-center mb-6">
                    <FiMail className="w-10 h-10 text-emerald-200" />
                  </div>
                  <h2 className="text-xl font-bold text-gray-900">Select an email to read</h2>
                  <p className="text-gray-500 mt-2 max-w-xs">Scan through your medical correspondence and see patient insights at a glance.</p>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Floating Compose Modal */}
      <ComposeModal
        isOpen={isComposeOpen}
        onClose={() => setIsComposeOpen(false)}
        accounts={emailAccounts}
        initialData={{
          to: toRecipients,
          subject: subject,
          body: body
        }}
        onSend={async (data) => {
          // Map redesign data to existing send handler
          setToRecipients(data.to.map((t: any) => ({ email: t.email, name: t.name })));
          setSubject(data.subject);
          setBody(data.body);
          // Trigger the form submit logic
          setTimeout(() => {
              const fakeEvent = { preventDefault: () => {} } as any;
              handleSendEmail(fakeEvent);
              setIsComposeOpen(false);
          }, 100);
        }}
      />

      {/* Legacy Modals */}
      <DeleteConfirmModal
        isOpen={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false);
          setAccountToDelete(null);
        }}
        onConfirm={confirmDeleteAccount}
        accountEmail={accountToDelete?.email || ''}
        isPrimary={accountToDelete?.isPrimary || false}
      />

      {showConfigModal && (
        <EmailConfigModal
          isOpen={showConfigModal}
          onClose={() => setShowConfigModal(false)}
          onSuccess={fetchEmailAccounts}
        />
      )}
    </div>
  );
}
