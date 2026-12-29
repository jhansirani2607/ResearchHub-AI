import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Save, Shield, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  changeUserPassword,
  clearActivityHistory,
  fetchDataSummary,
  updateAiPreferences,
  updateUserProfile,
} from '../../services/researchService.js';
import { getApiErrorMessage } from '../../services/api.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  InfoBanner,
  Input,
  Modal,
  Select,
} from '../../components/ui/index.js';

export function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [responseDetail, setResponseDetail] = useState(
    user?.ai_preferences?.response_detail || 'balanced'
  );
  const [citationStyle, setCitationStyle] = useState(
    user?.ai_preferences?.citation_style || 'page_numbers'
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [summary, setSummary] = useState(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadSummary = useCallback(async () => {
    try {
      const data = await fetchDataSummary();
      setSummary(data);
    } catch {
      // Optional summary card
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setBusy('profile');
    setError('');
    setNotice('');
    try {
      await updateUserProfile(fullName.trim());
      await refreshUser();
      setNotice('Profile updated successfully.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }
    setBusy('password');
    try {
      await changeUserPassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setNotice('Password changed successfully.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const handlePreferencesSave = async (e) => {
    e.preventDefault();
    setBusy('prefs');
    setError('');
    setNotice('');
    try {
      await updateAiPreferences({
        response_detail: responseDetail,
        citation_style: citationStyle,
      });
      await refreshUser();
      setNotice('AI response preferences saved.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const handleClearHistory = async () => {
    setBusy('clear');
    try {
      await clearActivityHistory();
      setClearModalOpen(false);
      setNotice('Activity history cleared.');
      await loadSummary();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="neutral">Personal · Account &amp; Preferences</Badge>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            Settings
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Manage your profile, security, AI response style, and workspace data.
          </p>
        </div>
        <Button
          variant="secondary"
          icon={LogOut}
          onClick={() => {
            logout();
            navigate('/login', { replace: true });
          }}
        >
          Sign Out
        </Button>
      </div>

      {error && (
        <InfoBanner variant="error" title="Action failed">
          {error}
        </InfoBanner>
      )}
      {notice && (
        <InfoBanner variant="success" title="Updated">
          {notice}
        </InfoBanner>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Profile */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Profile Information</CardTitle>
              <CardDescription>{user?.email}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProfileSave} className="space-y-4">
              <Input
                id="set-name"
                label="Full name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
              <Input
                id="set-email"
                label="Email address"
                value={user?.email || ''}
                disabled
                helperText="Email cannot be changed."
              />
              <Button type="submit" icon={Save} loading={busy === 'profile'}>
                Save Profile
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Change Password */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Change Password</CardTitle>
              <CardDescription>Verified securely against your current password</CardDescription>
            </div>
            <Shield className="h-4 w-4 text-brand-600" />
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePasswordChange} className="space-y-3" autoComplete="off">
              <Input
                id="set-cur-pw"
                type="password"
                label="Current password"
                autoComplete="new-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
              <Input
                id="set-new-pw"
                type="password"
                label="New password (min 8 characters)"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <Input
                id="set-conf-pw"
                type="password"
                label="Confirm new password"
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                required
              />
              <Button type="submit" variant="secondary" loading={busy === 'password'}>
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* AI Preferences */}
        <Card>
          <CardHeader>
            <CardTitle>AI Response Preferences</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePreferencesSave} className="space-y-4">
              <Select
                id="set-detail"
                label="Response detail level"
                value={responseDetail}
                onChange={(e) => setResponseDetail(e.target.value)}
                options={[
                  { value: 'concise', label: 'Concise & Scannable' },
                  { value: 'balanced', label: 'Balanced Academic' },
                  { value: 'detailed', label: 'Detailed Technical' },
                ]}
              />
              <Select
                id="set-citation"
                label="Citation style"
                value={citationStyle}
                onChange={(e) => setCitationStyle(e.target.value)}
                options={[
                  { value: 'page_numbers', label: 'Full ([Paper Title, p. X])' },
                  { value: 'minimal', label: 'Minimal inline' },
                ]}
              />
              <Button type="submit" variant="primary" icon={Save} loading={busy === 'prefs'}>
                Save Preferences
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Data Management */}
        <Card>
          <CardHeader>
            <CardTitle>Workspace Data Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {summary ? (
              <div className="grid grid-cols-2 gap-2 text-xs">
                {Object.entries(summary).map(([key, count]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                  >
                    <span className="capitalize text-slate-600">{key.replace('_', ' ')}</span>
                    <span className="font-semibold text-slate-900">{count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Loading workspace counts...</p>
            )}

            <div className="border-t border-slate-100 pt-3">
              <Button
                variant="danger"
                size="sm"
                icon={Trash2}
                onClick={() => setClearModalOpen(true)}
              >
                Clear Activity History
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Modal
        open={clearModalOpen}
        onClose={() => setClearModalOpen(false)}
        title="Clear activity history?"
        description="This permanently removes your recorded activity timeline. Your uploaded papers and saved items remain safe."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setClearModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={busy === 'clear'}
              onClick={handleClearHistory}
            >
              Clear History
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          Are you sure you want to clear all activity history entries?
        </p>
      </Modal>
    </div>
  );
}
